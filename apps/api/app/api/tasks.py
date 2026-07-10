from datetime import date, datetime, time

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models.entities import Project, Task
from app.models.enums import TaskStatus, TaskType
from app.schemas.common import ok
from app.schemas.task import TaskCreate, TaskOut, TaskUpdate
from app.services.projects import ensure_uncategorized_project

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def task_out(task: Task) -> dict:
    return TaskOut(
        id=task.id,
        title=task.title,
        project_id=task.project_id,
        project_name=task.project.name,
        type=task.type,
        status=task.status,
        priority=task.priority,
        work_date=task.work_date,
        start_date=task.start_date,
        due_date=task.due_date,
        next_action_date=task.next_action_date,
        completed_at=task.completed_at,
        note=task.note,
        source_log_id=task.source_log_id,
        created_at=task.created_at,
        updated_at=task.updated_at,
    ).model_dump()


@router.get("")
def list_tasks(
    date_: date | None = Query(default=None, alias="date"),
    start_date: date | None = Query(default=None, alias="startDate"),
    end_date: date | None = Query(default=None, alias="endDate"),
    project_id: str | None = Query(default=None, alias="projectId"),
    status: TaskStatus | None = None,
    type: TaskType | None = None,
    db: Session = Depends(get_db),
):
    stmt = select(Task).options(joinedload(Task.project))
    if date_:
        day_start = datetime.combine(date_, time.min)
        day_end = datetime.combine(date_, time.max)
        active_statuses = [TaskStatus.todo, TaskStatus.doing, TaskStatus.blocked]
        stmt = stmt.where(
            or_(
                and_(Task.status.in_(active_statuses), Task.next_action_date <= date_),
                and_(Task.completed_at >= day_start, Task.completed_at <= day_end),
            )
        )
    if start_date:
        stmt = stmt.where(Task.work_date >= start_date)
    if end_date:
        stmt = stmt.where(Task.work_date <= end_date)
    if project_id:
        stmt = stmt.where(Task.project_id == project_id)
    if status:
        stmt = stmt.where(Task.status == status)
    if type:
        stmt = stmt.where(Task.type == type)
    tasks = db.scalars(stmt.order_by(Task.next_action_date.asc(), Task.due_date.asc(), Task.updated_at.desc())).all()
    return ok([task_out(task) for task in tasks])


@router.post("")
def create_task(payload: TaskCreate, db: Session = Depends(get_db)):
    project = None
    if payload.project_id:
        project = db.get(Project, payload.project_id)
        if not project:
            raise HTTPException(status_code=404, detail="项目不存在")
    if not project:
        project = ensure_uncategorized_project(db)
    task = Task(
        title=payload.title,
        project_id=project.id,
        type=payload.type,
        status=payload.status,
        priority=payload.priority,
        work_date=payload.work_date,
        start_date=payload.start_date,
        due_date=payload.due_date,
        next_action_date=payload.next_action_date or payload.work_date,
        completed_at=datetime.now() if payload.status == TaskStatus.done else None,
        note=payload.note,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    task.project = project
    return ok(task_out(task))


@router.patch("/{task_id}")
def update_task(task_id: str, payload: TaskUpdate, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        if field == "project_id" and value and not db.get(Project, value):
            raise HTTPException(status_code=404, detail="项目不存在")
        setattr(task, field, value)
    if "status" in changes:
        if task.status == TaskStatus.done and task.completed_at is None:
            task.completed_at = datetime.now()
        elif task.status != TaskStatus.done:
            task.completed_at = None
    db.commit()
    db.refresh(task)
    task = db.scalar(select(Task).options(joinedload(Task.project)).where(Task.id == task.id))
    return ok(task_out(task))


@router.delete("/{task_id}")
def delete_task(task_id: str, db: Session = Depends(get_db)):
    task = db.get(Task, task_id)
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    db.delete(task)
    db.commit()
    return ok({"deleted": True})
