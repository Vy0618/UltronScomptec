from datetime import datetime, timezone, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from database.connection import get_db
from database.models import CNC, AdminIncident, User
from services.authService import get_current_user
from schemas.cnc import CNCCreate, CNCResponse, CNCStatusResponse, CNCUpdate
from schemas.telemetry import TelemetryHistoryResponse
from services.clock import is_online, normalize_datetime, OFFLINE_TIMEOUT_SECONDS, MAX_CLOCK_SKEW_SECONDS
from services.codeService import next_code as allocate_code
from services.eventRepository import event_table, ordered_query, observation, latest_event, latest_events
from services.utilization import calculate_utilization
from services.machineState import derive_diagnostics
from services.signalOutputs import derive_signal_outputs
from services.failureDistribution import summarize_failures

router = APIRouter(prefix="/cncs", tags=["CNC"])


def utcnow():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_cnc_or_404(db: Session, cnc_id: str) -> CNC:
    cnc = db.get(CNC, cnc_id)
    if not cnc:
        raise HTTPException(status_code=404, detail="CNC não encontrada")
    return cnc


def next_code(db: Session) -> str:
    return allocate_code(db, CNC, "CNC-")




@router.post("", response_model=CNCResponse, status_code=201)
def create_cnc(data: CNCCreate, db: Session = Depends(get_db)):
    cnc = CNC(code=next_code(db), name=data.name, description=data.description, status="SEM_COMUNICACAO")
    db.add(cnc)
    db.commit()
    db.refresh(cnc)
    return cnc


@router.get("", response_model=list[CNCResponse])
def list_cncs(db: Session = Depends(get_db)):
    cncs = db.scalars(select(CNC).order_by(CNC.code)).all()
    readings = latest_events(db, [cnc.id for cnc in cncs])
    result = []
    for cnc in cncs:
        current = status_response(cnc, readings.get(cnc.id))
        result.append(CNCResponse.model_validate(cnc).model_copy(update={
            key: getattr(current, key) for key in ("status", "status_since", "last_seen")
        }))
    return result


@router.get("/statuses", response_model=list[CNCStatusResponse])
def list_cnc_statuses(db: Session = Depends(get_db)):
    cncs = db.scalars(select(CNC).order_by(CNC.code)).all()
    readings = latest_events(db, [cnc.id for cnc in cncs])
    return [status_response(cnc, readings.get(cnc.id)) for cnc in cncs]


@router.get("/history", response_model=TelemetryHistoryResponse)
def get_fleet_history(machine_id: Optional[str] = Query(default=None),
                      start: Optional[datetime] = Query(default=None), end: Optional[datetime] = Query(default=None),
                      page: int = Query(default=1, ge=1), limit: int = Query(default=50, ge=1, le=500),
                      db: Session = Depends(get_db)):
    if machine_id:
        get_cnc_or_404(db, machine_id)
    return history_response(db, machine_id, start, end, page, limit)


@router.get("/{cnc_id}", response_model=CNCResponse)
def get_cnc(cnc_id: str, db: Session = Depends(get_db)):
    return cnc_response(db, get_cnc_or_404(db, cnc_id))


@router.put("/{cnc_id}", response_model=CNCResponse)
def update_cnc(cnc_id: str, data: CNCUpdate, db: Session = Depends(get_db)):
    cnc = get_cnc_or_404(db, cnc_id)
    if "name" in data.model_fields_set and data.name is None:
        raise HTTPException(status_code=422, detail="Nome não pode ser nulo")
    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(cnc, field, value)
    db.commit()
    db.refresh(cnc)
    return cnc_response(db, cnc)


@router.delete("/{cnc_id}", status_code=204)
def delete_cnc(cnc_id: str, db: Session = Depends(get_db)):
    db.delete(get_cnc_or_404(db, cnc_id))
    db.commit()


@router.get("/{cnc_id}/status", response_model=CNCStatusResponse)
def get_cnc_status(cnc_id: str, db: Session = Depends(get_db)):
    cnc = get_cnc_or_404(db, cnc_id)
    reading = latest_event(db, cnc_id)
    return status_response(cnc, reading)


def status_response(cnc, reading):
    last_seen = cnc.last_seen or (reading.received_at if reading else None)
    online = bool(reading and is_online(last_seen))
    status = cnc.status
    since = cnc.status_since
    if not online:
        status = "SEM_COMUNICACAO"
        since = last_seen + timedelta(seconds=OFFLINE_TIMEOUT_SECONDS) if last_seen else cnc.created_at
    elif not reading or not is_online(reading.timestamp, future_tolerance_seconds=MAX_CLOCK_SKEW_SECONDS):
        status = "DADOS_DESATUALIZADOS"
        since = reading.timestamp + timedelta(seconds=OFFLINE_TIMEOUT_SECONDS) if reading else cnc.created_at
    duration = int((utcnow() - since).total_seconds()) if since else 0
    return CNCStatusResponse(
        id=cnc.id, code=cnc.code, name=cnc.name, description=cnc.description, status=status,
        status_since=since, status_duration_seconds=max(0, duration), last_seen=last_seen,
        online=online, states=reading.digital_signals or {} if reading else {},
        diagnostics=derive_diagnostics(reading.digital_signals) if reading else [],
        signal_outputs=derive_signal_outputs(reading),
        gateway_online=online, last_known_status=cnc.status,
        telemetry_timestamp=reading.timestamp if reading else None,
        telemetry_received_at=reading.received_at if reading else None,
        extra_signals=reading.extra_signals if reading else {},
        digital_signals=reading.digital_signals if reading else {},
        analog_signals=reading.analog_signals if reading else {},
        voltage_24v=reading.voltage_24v if reading else None,
    )


@router.get("/{cnc_id}/history", response_model=TelemetryHistoryResponse)
def get_cnc_history(cnc_id: str, start: Optional[datetime] = Query(default=None), end: Optional[datetime] = Query(default=None), page: int = Query(default=1, ge=1), limit: int = Query(default=50, ge=1, le=500), db: Session = Depends(get_db)):
    get_cnc_or_404(db, cnc_id)
    return history_response(db, cnc_id, start, end, page, limit)


def history_response(db, cnc_id, start, end, page, limit):
    start = normalize_datetime(start) if start else None
    end = normalize_datetime(end) if end else None
    if start and end and start > end:
        raise HTTPException(status_code=422, detail="start deve ser anterior a end")
    table = event_table(cnc_id)
    query = ordered_query(table)
    if start:
        query = query.where(table.c.timestamp >= start)
    if end:
        query = query.where(table.c.timestamp <= end)
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    items = [observation(row) for row in db.execute(query.offset((page - 1) * limit).limit(limit)).all()]
    for item in items:
        item.signal_outputs = derive_signal_outputs(item)
    return TelemetryHistoryResponse(items=items, total=total, page=page, limit=limit)


@router.get("/{cnc_id}/failure-distribution")
def get_failure_distribution(cnc_id: str, days: int = Query(default=30, ge=1, le=90), db: Session = Depends(get_db)):
    cnc = get_cnc_or_404(db, cnc_id)
    end = utcnow()
    start = end - timedelta(days=days)
    table = event_table(cnc_id)
    readings = db.execute(select(table.c.digital_signals, table.c.extra_signals).where(
        table.c.timestamp >= start, table.c.timestamp <= end,
    ).order_by(table.c.timestamp, table.c.received_at, table.c.generation, table.c.arrival_order, table.c.id).execution_options(yield_per=500))
    return {"machine_id": cnc.id, "code": cnc.code, "days": days,
            **summarize_failures(readings)}


@router.get("/{cnc_id}/incidents", dependencies=[Depends(get_current_user)])
def get_cnc_incidents(cnc_id: str, db: Session = Depends(get_db)):
    get_cnc_or_404(db, cnc_id)
    rows = db.execute(
        select(AdminIncident, User.name).outerjoin(User, User.id == AdminIncident.assignee)
        .where(AdminIncident.machine_id == cnc_id)
        .order_by(AdminIncident.created_at.desc(), AdminIncident.id)
    ).all()
    return [{
        "id": incident.id, "machineId": incident.machine_code,
        "title": incident.title, "priority": incident.priority, "status": incident.status,
        "assigneeName": name or "Não atribuído", "note": incident.note,
        "attendance": incident.attendance,
        "createdAt": normalize_datetime(incident.created_at).replace(tzinfo=timezone.utc).isoformat(),
    } for incident, name in rows]


@router.get("/{cnc_id}/utilization")
def get_cnc_utilization(cnc_id: str, db: Session = Depends(get_db)):
    get_cnc_or_404(db, cnc_id)
    now = utcnow()
    start = now - timedelta(hours=24, seconds=OFFLINE_TIMEOUT_SECONDS)
    table = event_table(cnc_id)
    readings = [observation(row) for row in db.execute(ordered_query(table, descending=False).where(
        table.c.timestamp >= start, table.c.timestamp <= now,
    )).all()]
    return calculate_utilization(readings, now)


def cnc_response(db, cnc):
    response = CNCResponse.model_validate(cnc)
    current = get_cnc_status(cnc.id, db)
    return response.model_copy(update={"status": current.status, "status_since": current.status_since, "last_seen": current.last_seen})
