from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.models.entities import Project, Task
from app.models.enums import ProjectStatus
from app.schemas.common import ok
from app.schemas.project import ProjectCreate, ProjectOut, ProjectUpdate
from app.services.projects import UNCATEGORIZED_PROJECT_NAME, ensure_uncategorized_project

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("")
def list_projects(status: ProjectStatus | None = None, db: Session = Depends(get_db)):
    ensure_uncategorized_project(db)
    stmt = select(Project)
    if status:
        stmt = stmt.where(Project.status == status)
    projects = db.scalars(stmt.order_by(Project.updated_at.desc())).all()
    return ok([ProjectOut.model_validate(project).model_dump() for project in projects])


@router.post("")
def create_project(payload: ProjectCreate, db: Session = Depends(get_db)):
    project = Project(name=payload.name.strip(), description=payload.description)
    db.add(project)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="项目名称已存在") from exc
    db.refresh(project)
    return ok(ProjectOut.model_validate(project).model_dump())


@router.patch("/{project_id}")
def update_project(project_id: str, payload: ProjectUpdate, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        if field == "name" and value:
            value = value.strip()
        setattr(project, field, value)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="项目名称已存在") from exc
    db.refresh(project)
    return ok(ProjectOut.model_validate(project).model_dump())


@router.delete("/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="项目不存在")
    if project.name == UNCATEGORIZED_PROJECT_NAME:
        raise HTTPException(status_code=400, detail="未归类项目不能删除")
    task_count = db.scalar(select(func.count()).select_from(Task).where(Task.project_id == project_id))
    if task_count:
        raise HTTPException(status_code=400, detail="项目下有关联任务，请改为归档")
    db.delete(project)
    db.commit()
    return ok({"deleted": True})
