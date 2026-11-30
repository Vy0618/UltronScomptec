from itertools import product
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from services.failureDistribution import classify_failure, summarize_failures


def test_all_six_signal_combinations_and_priority():
    keys = ('ativo', 'inativo', 'emergencia', 'motor_ligado', 'alarme', 'porta_aberta')
    for values in product((False, True), repeat=6):
        states = dict(zip(keys, values))
        code = classify_failure(states)
        if code == 'door_emergency':
            assert states['porta_aberta'] and states['emergencia']
        elif code == 'emergency':
            assert states['emergencia'] and not states['porta_aberta']
        elif code == 'alarm':
            assert states['alarme'] and not states['emergencia']
        elif code == 'activity_conflict':
            assert states['ativo'] and states['inativo'] and not states['emergencia'] and not states['alarme']
        else:
            assert not states['emergencia'] and not states['alarme'] and not (states['ativo'] and states['inativo'])
    assert classify_failure({'emergency': True, 'porta_aberta': True}) == 'door_emergency'
    assert classify_failure({'alarm': True}) == 'alarm'
    assert classify_failure({'emergencia': False, 'emergency': True}) == 'emergency'
    assert classify_failure({}) is None


def test_labels_cannot_invent_faults_and_repeats_do_not_change_category():
    extra = {'simulated_failure': {'occurrence_id': 'one', 'type': 'overcurrent', 'label': 'Fictícia'}}
    result = summarize_failures([
        ({'ativo': True}, extra),
        ({'porta_aberta': True}, extra),
        ({'inativo': True}, extra),
        ({'emergencia': True, 'porta_aberta': True}, extra),
        ({'emergencia': True}, extra),
        ({'alarme': True}, {'simulated_failure': {'occurrence_id': 'two'}}),
    ])
    assert result['total'] == 2
    assert {item['type']: item['count'] for item in result['items']} == {'door_emergency': 1, 'alarm': 1}
