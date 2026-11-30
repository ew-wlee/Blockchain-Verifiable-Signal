"""Run: python -m web_service.server. No wallet, model or external Python packages required."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import re
import threading
import time
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from .recovery import ROOT, SCENARIOS, execute, storage

STATIC = ROOT / 'web' / 'dist'
ANCHOR = json.loads((ROOT / 'deployments/sepolia.json').read_text())
RPC_URL = os.environ.get('SEPOLIA_RPC_URL', 'https://ethereum-sepolia-rpc.publicnode.com')
GATE_PATH = ROOT / 'deployments/signal-gate.sepolia.json'
GATE = json.loads(GATE_PATH.read_text()) if GATE_PATH.exists() else {}
GATE_ADDRESS = os.environ.get('SIGNAL_GATE_ADDRESS', GATE.get('contract_address', ''))
if GATE_ADDRESS and not re.fullmatch(r'0x[0-9a-fA-F]{40}', GATE_ADDRESS):
    raise ValueError('Invalid SIGNAL_GATE_ADDRESS')
RPC_LOCK = threading.Lock()
LIVE_CACHE = None


def rpc(method, params):
    request = Request(RPC_URL, data=json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params}).encode(),
                      headers={'Content-Type': 'application/json', 'User-Agent': 'SignalArchive/1.0'})
    with urlopen(request, timeout=15) as response:
        result = json.loads(response.read(262144))
    if 'error' in result:
        raise ValueError('Sepolia RPC returned an error')
    return result['result']


class Handler(BaseHTTPRequestHandler):
    server_version = 'SignalArchive/1.0'

    def send(self, status, body, content_type='application/json', headers=None):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Referrer-Policy', 'no-referrer')
        self.send_header('Cache-Control', 'no-store' if content_type == 'application/json' else 'no-cache')
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def json(self, status, data):
        self.send(status, json.dumps(data, allow_nan=False).encode())

    def do_OPTIONS(self):
        self.send(204, b'', headers={'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'})

    def do_GET(self):
        path = urlsplit(self.path).path
        try:
            if path == '/api/health':
                return self.json(200, {'ok': True, 'storage': 'simulated', 'chain_id': 11155111})
            if path == '/api/config':
                config = json.loads((STATIC / 'config.json').read_text())
                config['gate_address'] = GATE_ADDRESS or None
                return self.json(200, config)
            if path == '/api/registry':
                try:
                    return self.json(200, self.registry_record())
                except Exception:
                    return self.json(503, {'error': 'Live Sepolia query unavailable. No live verification was completed.'})
            if path.startswith('/api/storage/'):
                scenario = path.removeprefix('/api/storage/')
                if scenario not in SCENARIOS:
                    return self.json(404, {'error': 'Unknown scenario'})
                return self.json(200, storage(scenario))
            if path.startswith('/api/recover/') or path.startswith('/api/download/'):
                scenario = path.rsplit('/', 1)[-1]
                if scenario not in SCENARIOS:
                    return self.json(404, {'error': 'Unknown scenario'})
                result, download = execute(scenario)
                if path.startswith('/api/recover/'):
                    return self.json(200, result)
                if download is None:
                    return self.json(409, {'error': 'Recovery failed; there is no recovered download'})
                return self.send(200, download, 'application/zip', {'Content-Disposition': f'attachment; filename="recovered-{scenario}.zip"'})
            if path.startswith('/api/'):
                return self.json(404, {'error': 'Not found'})
            # Explicit public assets only. Never serve the repository, .env or deployment secrets.
            relative = 'index.html' if path == '/' else path.lstrip('/')
            file = (STATIC / relative).resolve()
            if not file.is_relative_to(STATIC.resolve()) or not file.is_file() or any(p.startswith('.') for p in Path(relative).parts):
                return self.json(404, {'error': 'Not found'})
            mime = mimetypes.guess_type(file.name)[0] or 'application/octet-stream'
            return self.send(200, file.read_bytes(), mime)
        except (BrokenPipeError, ConnectionResetError):
            pass
        except Exception:
            self.json(500, {'error': 'Service could not complete this request'})

    def registry_record(self):
        global LIVE_CACHE
        with RPC_LOCK:
            if LIVE_CACHE and time.monotonic() - LIVE_CACHE[0] < 30:
                return LIVE_CACHE[1]
            if int(rpc('eth_chainId', []), 16) != 11155111:
                raise ValueError('RPC is not Sepolia')
            config = json.loads((STATIC / 'config.json').read_text())
            block = rpc('eth_blockNumber', [])
            raw = rpc('eth_call', [{'to': ANCHOR['contract_address'], 'data': config['registry_selector'] + ANCHOR['object_id'][2:]}, block])
            if not re.fullmatch(r'0x[0-9a-fA-F]{384}', raw):
                raise ValueError('Invalid registry response')
            words = [raw[2+i*64:2+(i+1)*64] for i in range(6)]
            record = {'provider': '0x'+words[0][-40:], 'data_hash': '0x'+words[1], 'model_hash': '0x'+words[2],
                      'signal_hash': '0x'+words[3], 'manifest_hash': '0x'+words[4], 'timestamp': int(words[5],16),
                      'block_number': int(block,16), 'chain_id':11155111, 'contract_address': ANCHOR['contract_address'],
                      'object_id': ANCHOR['object_id'], 'source': 'live_rpc', 'queried_at': int(time.time())}
            LIVE_CACHE = (time.monotonic(), record)
            return record


def main():
    host = os.environ.get('HOST', '127.0.0.1')
    port = int(os.environ.get('PORT', '8080'))
    server = ThreadingHTTPServer((host, port), Handler)
    server.daemon_threads = True
    print(f'Signal Archive listening at http://{host}:{port}', flush=True)
    server.serve_forever()


if __name__ == '__main__':
    main()
