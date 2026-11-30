"""Fixed demonstration scenarios using the existing codec and verifier, not saved results."""
from functools import lru_cache
import io
import json
from pathlib import Path
import threading
import zipfile

from retrieval.bundle import pack_bundle, unpack_bundle, trace_signal
from retrieval.engine import Environment, Response, prepare, run_round

ROOT = Path(__file__).resolve().parents[1]
SCENARIOS = ('normal', 'partial', 'insufficient')
LOCK = threading.Lock()


@lru_cache(maxsize=1)
def inputs():
    anchor = json.loads((ROOT / 'deployments/sepolia.json').read_text())
    payload = pack_bundle(ROOT / 'artifacts/step2/bundle')
    files = tuple({'name': name, 'bytes': len(content)}
                  for name, content in unpack_bundle(payload).items())
    return anchor, prepare(payload, anchor), files


def storage_responses(prepared, scenario):
    """The preview and recovery share the same deterministic byte-level faults."""
    if scenario not in SCENARIOS:
        raise ValueError('Unknown recovery scenario')
    responses, nodes = [], []
    for i, shard in enumerate(prepared.fragments):
        silent = scenario != 'normal' and (i == 0 or (scenario == 'insufficient' and i >= 4))
        corrupt = scenario != 'normal' and i == 1
        status = 'silent' if silent else 'corrupt' if corrupt else 'available'
        nodes.append({'index': i, 'status': status})
        if not silent:
            data = bytes([shard[0] ^ 1]) + shard[1:] if corrupt else shard
            responses.append(Response(i, prepared.object_id, i, data, 20.0 + i * 10))
    return responses, nodes


def storage(scenario):
    if scenario not in SCENARIOS:
        raise ValueError('Unknown recovery scenario')
    with LOCK:
        _, prepared, files = inputs()
        _, nodes = storage_responses(prepared, scenario)
        return {'scenario': scenario, 'files': files, 'nodes': nodes,
                'object_id': prepared.object_id, 'scheme': 'RS(3,6)',
                'total_fragments': prepared.n, 'required_fragments': prepared.k,
                'available_fragments': sum(n['status'] == 'available' for n in nodes),
                'original_bytes': prepared.original_size,
                'stored_bytes': sum(map(len, prepared.fragments)),
                'network_mode': 'simulated_storage'}


@lru_cache(maxsize=3)
def _execute(scenario):
    if scenario not in SCENARIOS:
        raise ValueError('Unknown recovery scenario')
    _, prepared, _ = inputs()
    responses, nodes = storage_responses(prepared, scenario)
    result, payload = run_round(prepared, Environment(), responses=responses, run_id='public-web-demo')
    result.update(scenario=scenario, nodes=nodes, network_mode='simulated_storage',
                  anchor_mode='saved_sepolia_snapshot', required_fragments=prepared.k,
                  download_url=f'/api/download/{scenario}' if result['accepted'] else None)
    download = None
    if result['accepted']:
        result['trace'] = trace_signal(payload)
        stream = io.BytesIO()
        # Download contains actually reconstructed bytes, never the source directory.
        with zipfile.ZipFile(stream, 'w', zipfile.ZIP_STORED) as archive:
            for name, content in unpack_bundle(payload).items():
                info = zipfile.ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
                archive.writestr(info, content)
        download = stream.getvalue()
    return result, download


def execute(scenario):
    # Bound expensive preparation/decoding to one worker and cache only three fixed scenarios.
    with LOCK:
        return _execute(scenario)
