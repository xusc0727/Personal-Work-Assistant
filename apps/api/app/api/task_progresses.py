from datetime import date, datetime

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models.entities import Task, TaskProgress
from app.models.enums import TaskStatus
from app.schemas.common import ok
from app.schemas.task_progress import TaskProgressCreate, TaskProgressOut, TaskProgressUpdate

router = APIRouter(tags=["task-progresses"])


def progress_out(progress: TaskProgress) -> dict:
    task = progress.task
    return TaskProgressOut(
        id=progress.id,
        task_id=task.id,
        task_title=task.title,
        project_id=task.project_id,
        project_name=task.project.name,
        progress_date=progress.progress_date,
        content=progress.content,
        status_after=progress.status_after,
        next_action_date=progress.next_action_date,
        created_at=progress.created_at,
        updated_at=progress.updated_at,
    ).model_dump()


def get_progress(progress_id: str, db: Session) -> TaskProgress:
    progress = db.scalar(
        select(TaskProgress)
        .options(joinedload(TaskProgress.task).joinedload(Task.project))
        .where(TaskProgress.id == progress_id)
    )
    if not progress:
        raise HTTPException(status_code=404, detail="任务进度不存在")
    return progress


def apply_task_updates(task: Task, status_after: TaskStatus | None, next_action_date: date | None) -> None:
    if status_after is not None:
        task.status = status_after
        if status_after == TaskStatus.done and task.completed_at is None:
            task.completed_at = datetime.now()
        elif status_after != TaskStatus.done:
            task.completed_at = None
    if next_action_date is not None:
        task.next_action_date = next_action_date


@router.get("/api/task-progresses")
def list_task_progresses(
    date_: date | None = Query(default=None, alias="date"),
    start_date: date | None = Query(default=None, alias="startDate"),
    end_date: date | None = Query(default=None, alias="endDate"),
    task_id: str | None = Query(default=None, alias="taskId"),
    project_id: str | None = Query(default=None, alias="projectId"),
    db: Session = Depends(get_db),
):
    stmt = select(TaskProgress).options(joinedload(TaskProgress.task).joinedload(Task.project))
    if date_:
        stmt = stmt.where(TaskProgress.progress_date == date_)
    if start_date:
        stmt = stmt.where(TaskProgress.progress_date >= start_date)
    if end_date:
        stmt = stmt.where(TaskProgress.progress_date <= end_date)
    if task_id:
        stmt = stmt.where(TaskProgress.task_id == task_id)
    if project_id:
        stmt = stmt.join(TaskProgress.task).where(Task.project_id == project_id)
    progresses = db.scalars(stmt.order_by(TaskProgress.progress_date.desc(), TaskProgress.created_at.desc())).all()
    return ok([progress_out(progress) for progress in progresses])


@router.post("/api/tasks/{task_id}/progresses")
def create_task_progress(task_id: str, payload: TaskProgressCreate, db: Session = Depends(get_db)):
    task = db.scalar(select(Task).options(joinedload(Task.project)).where(Task.id == task_id))
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    if not payload.content.strip():
        raise HTTPException(status_code=422, detail="进度说明不能为空")
    progress = TaskProgress(
        task_id=task.id,
        progress_date=payload.progress_date,
        content=payload.content.strip(),
        status_after=payload.status_after,
        next_action_date=payload.next_action_date,
    )
    db.add(progress)
    apply_task_updates(task, payload.status_after, payload.next_action_date)
    db.commit()
    return ok(progress_out(get_progress(progress.id, db)))


@router.patch("/api/task-progresses/{progress_id}")
def update_task_progress(progress_id: str, payload: TaskProgressUpdate, db: Session = Depends(get_db)):
    progress = get_progress(progress_id, db)
    changes = payload.model_dump(exclude_unset=True)
    if "content" in changes and changes["content"] is not None and not changes["content"].strip():
        raise HTTPException(status_code=422, detail="进度说明不能为空")
    for field, value in changes.items():
        if field == "content" and value is not None:
            value = value.strip()
        setattr(progress, field, value)
    if "status_after" in changes or "next_action_date" in changes:
        apply_task_updates(
            progress.task,
            progress.status_after if "status_after" in changes else None,
            progress.next_action_date if "next_action_date" in changes else None,
        )
    db.commit()
    return ok(progress_out(get_progress(progress.id, db)))


@router.delete("/api/task-progresses/{progress_id}")
def delete_task_progress(progress_id: str, db: Session = Depends(get_db)):
    progress = get_progress(progress_id, db)
    db.delete(progress)
    db.commit()
    return ok({"deleted": True})
