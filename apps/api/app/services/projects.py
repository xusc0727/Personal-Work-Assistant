from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import Project
from app.models.enums import ProjectStatus

UNCATEGORIZED_PROJECT_NAME = "未归类"


def get_or_create_project(db: Session, name: str | None) -> Project:
    project_name = (name or UNCATEGORIZED_PROJECT_NAME).strip() or UNCATEGORIZED_PROJECT_NAME
    project = db.scalar(select(Project).where(Project.name == project_name))
    if project:
        return project
    project = Project(name=project_name, description=None, status=ProjectStatus.active)
    db.add(project)
    db.flush()
    return project


def ensure_uncategorized_project(db: Session) -> Project:
    return get_or_create_project(db, UNCATEGORIZED_PROJECT_NAME)
