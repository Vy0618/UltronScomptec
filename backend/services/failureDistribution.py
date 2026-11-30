"""Classify simulated occurrences using only the observed IHM/PLC signals."""
from collections import Counter

FAILURE_TYPES = {
    "alarm": "Alarme acionado",
    "emergency": "Emergência acionada",
    "door_emergency": "Porta aberta com emergência",
    "activity_conflict": "Ativo e inativo simultâneos",
}


def classify_failure(states):
    states = {str(key).lower(): value for key, value in (states or {}).items()}
    emergency = states.get("emergencia") is True or states.get("emergency") is True
    if emergency and states.get("porta_aberta") is True:
        return "door_emergency"
    if emergency:
        return "emergency"
    if states.get("alarme") is True or states.get("alarm") is True:
        return "alarm"
    if states.get("ativo") is True and states.get("inativo") is True:
        return "activity_conflict"
    return None


def summarize_failures(readings):
    counts = Counter()
    seen = set()
    for states, extra in readings:
        failure = extra.get("simulated_failure") if isinstance(extra, dict) else None
        if not isinstance(failure, dict):
            continue
        code, occurrence = classify_failure(states), failure.get("occurrence_id")
        if code is None:
            continue
        if not isinstance(occurrence, str) or not occurrence or occurrence in seen:
            continue
        seen.add(occurrence)
        counts[code] += 1
    total = sum(counts.values())
    return {
        "total": total,
        "simulated": True,
        "items": [
            {"type": code, "label": FAILURE_TYPES[code], "count": count,
             "percent": count * 100 / total}
            for code, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))
        ],
    }
