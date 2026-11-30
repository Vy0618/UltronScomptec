"""Exporta somente leituras simuladas da CNC-001 para a demonstração estática."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import sys
from types import SimpleNamespace
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from services.machineState import machine_active_from_states
from services.utilization import calculate_utilization
from services.failureDistribution import classify_failure, FAILURE_TYPES


def export(api):
    def get(path):
        with urlopen(api + path, timeout=15) as response:
            return json.load(response)

    machine = next(item for item in get('/cncs') if item['code'] == 'CNC-001')
    as_of = datetime.now(timezone.utc).replace(microsecond=0)
    rows = []
    page = 1
    while True:
        history = get(f"/cncs/{machine['id']}/history?page={page}&limit=500&end={as_of.isoformat().replace('+00:00', 'Z')}")
        for row in history['items']:
            extra = row.get('extra_signals') or {}
            if extra.get('source') != 'simulated' or not str(extra.get('simulation_batch', '')).startswith('failures-'):
                continue
            states = {key: row['states'][key] for key in ('ativo', 'inativo', 'emergencia', 'motor_ligado', 'alarme', 'porta_aberta')}
            metadata = {'source': 'simulated'}
            failure = extra.get('simulated_failure')
            if failure:
                code = classify_failure(states)
                assert code, 'Falha simulada sem sinais correspondentes'
                metadata['simulated_failure'] = {'type': code, 'label': FAILURE_TYPES[code], 'occurrence_id': failure['occurrence_id']}
            rows.append({
                'id': f'demo-reading-{len(rows) + 1}', 'machine_id': 'demo-cnc-001',
                'timestamp': row['timestamp'], 'received_at': row['timestamp'],
                'states': states, 'digital_signals': states, 'machine_active': machine_active_from_states(states),
                'voltage_24v': None, 'analog_signals': {}, 'extra_signals': metadata,
                'signal_outputs': row.get('signal_outputs', []),
            })
        if page * 500 >= history['total']:
            break
        page += 1
    assert rows, 'Nenhum histórico simulado encontrado'
    latest = rows[0]
    observed = datetime.fromisoformat(latest['timestamp'].replace('Z', '+00:00'))
    snapshot = {
        'as_of': as_of.isoformat().replace('+00:00', 'Z'),
        'machine': {
            'id': 'demo-cnc-001', 'code': 'CNC-001', 'name': 'CNC de demonstração',
            'description': 'Histórico simulado dos seis sinais da IHM/CLP',
            'status': 'SEM_COMUNICACAO', 'online': False, 'last_known_status': 'OPERANDO',
            'last_seen': latest['timestamp'], 'telemetry_timestamp': latest['timestamp'],
            'status_since': (observed + timedelta(seconds=10)).isoformat().replace('+00:00', 'Z'),
            'states': latest['states'], 'analog_signals': {}, 'extra_signals': {'source': 'simulated'},
            'voltage_24v': None, 'diagnostics': [], 'signal_outputs': latest['signal_outputs'],
        },
        'readings': rows,
        'utilization': calculate_utilization([
            SimpleNamespace(**{**row, 'timestamp': datetime.fromisoformat(row['timestamp'].replace('Z', '+00:00'))})
            for row in rows
        ], as_of, timeout=10),
    }
    output = ROOT / 'frontend/src/data/staticDemo.json'
    output.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(rows)} leituras simuladas exportadas para {output}; referência {snapshot["as_of"]}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--api', default='http://127.0.0.1:8000/api')
    export(parser.parse_args().api.rstrip('/'))
