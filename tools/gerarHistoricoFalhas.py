"""Acrescenta histórico fictício via API, sem apagar leituras existentes."""
import argparse
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import random
import sys
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
from services.failureDistribution import FAILURE_TYPES


def simulated_states(code, active=True):
    return {
        "ativo": not active or code == "activity_conflict",
        "inativo": active,
        "emergencia": active and code in ("emergency", "door_emergency"),
        "motor_ligado": not active,
        "alarme": active and code == "alarm",
        "porta_aberta": active and code == "door_emergency",
    }


def run(api):
    def request(path, body=None):
        data = json.dumps(body).encode() if body is not None else None
        with urlopen(Request(api + path, data=data, headers={"Content-Type": "application/json"}), timeout=15) as response:
            return json.load(response)

    machine = next(item for item in request("/cncs") if item["code"] == "CNC-001")
    # Anchor at UTC midnight: repeated runs on the same day are idempotent.
    anchor = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    types = [code for code, count in zip(FAILURE_TYPES, (21, 13, 10, 6)) for _ in range(count)]
    random.Random(42).shuffle(types)
    for index, code in enumerate(types):
        occurred = anchor - timedelta(hours=1 + index * 14)
        occurrence = f"demo-failure-{anchor.date()}-{index:02d}"
        for phase, seconds in (("failure", 0), ("repeat", 5), ("recovery", 9)):
            active = phase != "recovery"
            extra = {"source": "simulated", "simulation_batch": f"failures-{anchor.date()}"}
            if active:
                extra["simulated_failure"] = {"type": code, "label": FAILURE_TYPES[code], "occurrence_id": occurrence}
            request("/events", {
                "machine_id": machine["id"], "event_id": f"{occurrence}-{phase}",
                "timestamp": (occurred + timedelta(seconds=seconds)).isoformat(),
                "states": simulated_states(code, active),
                "extra_signals": extra,
            })
    print("CNC-001: 50 ocorrências simuladas; 150 leituras (falha, repetição e recuperação).")
    print(json.dumps(request(f"/cncs/{machine['id']}/failure-distribution"), ensure_ascii=False))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--api", default="http://127.0.0.1:8000/api")
    run(parser.parse_args().api.rstrip("/"))
