from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.enums import TaskStatus


class TaskProgressCreate(BaseModel):
    progress_date: date = Field(alias="progressDate")
    content: str = Field(min_length=1, max_length=4000)
    status_after: TaskStatus | None = Field(default=None, alias="statusAfter")
    next_action_date: date | None = Field(default=None, alias="nextActionDate")

    model_config = {"populate_by_name": True}


class TaskProgressUpdate(BaseModel):
    progress_date: date | None = Field(default=None, alias="progressDate")
    content: str | None = Field(default=None, min_length=1, max_length=4000)
    status_after: TaskStatus | None = Field(default=None, alias="statusAfter")
    next_action_date: date | None = Field(default=None, alias="nextActionDate")

    model_config = {"populate_by_name": True}


class TaskProgressOut(BaseModel):
    id: str
    task_id: str
    task_title: str
    project_id: str
    project_name: str
    progress_date: date
    content: str
    status_after: TaskStatus | None
    next_action_date: date | None
    created_at: datetime
    updated_at: datetime
