import io
import json
from pathlib import Path
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import urlopen
import zipfile

from web_service.recovery import ROOT, execute, inputs, storage, storage_responses
from web_service.server import Handler, ThreadingHTTPServer, ANCHOR
import web_service.server as service


class RecoveryTests(unittest.TestCase):
    def test_actual_recovery_and_failed_download(self):
        for scenario in ('normal', 'partial'):
            result, archive = execute(scenario)
            self.assertTrue(result['accepted'])
            self.assertEqual(result['reconstructed_manifest_hash'], ANCHOR['manifest_hash'])
            with zipfile.ZipFile(io.BytesIO(archive)) as recovered:
                self.assertEqual(len(recovered.namelist()), 6)
                for name in recovered.namelist():
                    self.assertEqual(recovered.read(name), (ROOT / 'artifacts/step2/bundle' / name).read_bytes())
        result, archive = execute('insufficient')
        self.assertFalse(result['accepted'])
        self.assertEqual(result['valid_fragments'], 2)
        self.assertIsNone(archive)
        self.assertIsNone(result['download_url'])

    def test_only_presets(self):
        with self.assertRaises(ValueError):
            execute('../../.env')
        with self.assertRaises(ValueError):
            storage('../../.env')

    def test_preparation_and_fault_preview_do_not_recover(self):
        with patch('web_service.recovery.run_round', side_effect=AssertionError('premature recovery')):
            for scenario, intact in (('normal', 6), ('partial', 4), ('insufficient', 2)):
                preview = storage(scenario)
                self.assertEqual(preview['available_fragments'], intact)
                self.assertEqual(preview['required_fragments'], 3)
                self.assertEqual(preview['stored_bytes'], preview['original_bytes'] * 2)
                self.assertEqual(len(preview['files']), 6)
                for file in preview['files']:
                    self.assertEqual(file['bytes'], (ROOT / 'artifacts/step2/bundle' / file['name']).stat().st_size)
                self.assertNotIn('accepted', preview)
                self.assertNotIn('download_url', preview)

    def test_preview_faults_are_real_and_match_recovery_without_mutating_originals(self):
        _, prepared, _ = inputs()
        original = prepared.fragments
        for scenario in ('normal', 'partial', 'insufficient'):
            responses, nodes = storage_responses(prepared, scenario)
            self.assertEqual(nodes, storage(scenario)['nodes'])
            self.assertEqual(nodes, execute(scenario)[0]['nodes'])
            by_index = {r.index: r.data for r in responses}
            for node in nodes:
                i = node['index']
                if node['status'] == 'silent':
                    self.assertNotIn(i, by_index)
                elif node['status'] == 'corrupt':
                    self.assertNotEqual(by_index[i], original[i])
                    self.assertEqual(by_index[i][1:], original[i][1:])
                    self.assertEqual(by_index[i][0], original[i][0] ^ 1)
                else:
                    self.assertEqual(by_index[i], original[i])
        self.assertEqual(prepared.fragments, original)
        self.assertEqual(storage('normal')['available_fragments'], 6)


class HttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f'http://127.0.0.1:{cls.server.server_port}'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def get(self, path):
        with urlopen(self.base+path, timeout=30) as response:
            return response.status, response.read()

    def test_health_and_public_assets(self):
        self.assertEqual(self.get('/api/health')[0], 200)
        self.assertIn(b'Signal Archive', self.get('/')[1])
        config = json.loads(self.get('/api/config')[1])
        self.assertEqual(config['chain_id'], 11155111)
        self.assertNotIn('private', json.dumps(config).lower())

    def test_no_source_or_secret_serving(self):
        for path in ('/.env', '/../.env', '/contracts/SignalGate.sol', '/api/download/unknown', '/api/config/anything',
                     '/api/storage/unknown', '/api/storage/extra/normal'):
            with self.assertRaises(HTTPError) as error:
                self.get(path)
            self.assertEqual(error.exception.code, 404)

    def test_storage_endpoint_and_independent_presets(self):
        with patch('web_service.server.execute', side_effect=AssertionError('preview must not recover')):
            for scenario, intact in (('normal', 6), ('partial', 4), ('insufficient', 2), ('normal', 6)):
                result = json.loads(self.get('/api/storage/' + scenario)[1])
                self.assertEqual(result['scenario'], scenario)
                self.assertEqual(result['available_fragments'], intact)
                self.assertEqual(len(result['files']), 6)
                self.assertEqual(len(result['nodes']), 6)

    def test_failed_recovery_has_no_download(self):
        with self.assertRaises(HTTPError) as error:
            self.get('/api/download/insufficient')
        self.assertEqual(error.exception.code, 409)

    def test_live_rpc_failure_never_becomes_snapshot_success(self):
        service.LIVE_CACHE = None
        with patch.object(service, 'rpc', side_effect=OSError('offline')):
            with self.assertRaises(HTTPError) as error:
                self.get('/api/registry')
            self.assertEqual(error.exception.code, 503)
            self.assertIn(b'No live verification', error.exception.read())

    def test_live_record_decode_and_chain_identity(self):
        service.LIVE_CACHE = None
        provider = ANCHOR['provider'][2:].lower().rjust(64, '0')
        raw = '0x'+provider+''.join(ANCHOR[key][2:] for key in ('data_hash','model_hash','signal_hash','manifest_hash'))+hex(int(ANCHOR['registration_timestamp']))[2:].rjust(64,'0')
        with patch.object(service, 'rpc', side_effect=['0xaa36a7', '0x123', raw]):
            record = json.loads(self.get('/api/registry')[1])
            self.assertEqual(record['manifest_hash'], ANCHOR['manifest_hash'])
            self.assertEqual(record['source'], 'live_rpc')
            self.assertEqual(record['block_number'], 291)
        service.LIVE_CACHE = None
        with patch.object(service, 'rpc', return_value='0x1'):
            with self.assertRaises(HTTPError) as error:
                self.get('/api/registry')
            self.assertEqual(error.exception.code, 503)
        service.LIVE_CACHE = None


if __name__ == '__main__':
    unittest.main()
