from datetime import date, datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Task, WorkLog
from app.schemas.common import ok
from app.schemas.worklog import ParseWorkLogRequest, ParseWorkLogResponse, WorkLogCreate, WorkLogOut, WorkLogSaveResponse
from app.services.ai import parse_worklog
from app.services.projects import get_or_create_project

router = APIRouter(tags=["worklogs"])


@router.get("/api/worklogs")
def list_worklogs(
    date_: date | None = Query(default=None, alias="date"),
    start_date: date | None = Query(default=None, alias="startDate"),
    end_date: date | None = Query(default=None, alias="endDate"),
    db: Session = Depends(get_db),
):
    stmt = select(WorkLog)
    if date_:
        stmt = stmt.where(WorkLog.work_date == date_)
    if start_date:
        stmt = stmt.where(WorkLog.work_date >= start_date)
    if end_date:
        stmt = stmt.where(WorkLog.work_date <= end_date)
    logs = db.scalars(stmt.order_by(WorkLog.created_at.desc())).all()
    return ok([WorkLogOut.model_validate(log).model_dump() for log in logs])


@router.post("/api/ai/parse-worklog")
def parse_worklog_route(payload: ParseWorkLogRequest):
    candidates = parse_worklog(payload.raw_input, payload.work_date)
    return ok(ParseWorkLogResponse(candidates=candidates).model_dump(by_alias=True))


@router.post("/api/worklogs")
def create_worklog(payload: WorkLogCreate, db: Session = Depends(get_db)):
    log = WorkLog(raw_input=payload.raw_input, work_date=payload.work_date, parsed_task_ids=[])
    db.add(log)
    db.flush()

    task_ids: list[str] = []
    for item in payload.tasks:
        project = get_or_create_project(db, item.project_name)
        if item.project_id:
            project = db.get(type(project), item.project_id) or project
        task = Task(
            title=item.title,
            project_id=project.id,
            type=item.type,
            status=item.status,
            priority=item.priority,
            work_date=item.work_date,
            start_date=item.start_date,
            due_date=item.due_date,
            next_action_date=item.next_action_date or item.work_date,
            completed_at=datetime.now() if item.status.value == "done" else None,
            note=item.note,
            source_log_id=log.id,
        )
        db.add(task)
        db.flush()
        task_ids.append(task.id)
    log.parsed_task_ids = task_ids
    db.commit()
    return ok(WorkLogSaveResponse(workLogId=log.id, taskIds=task_ids).model_dump(by_alias=True))
