from datetime import date, datetime

from pydantic import BaseModel, Field

from app.models.enums import Priority, TaskStatus, TaskType


class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    project_id: str | None = Field(default=None, alias="projectId")
    project_name: str | None = Field(default=None, alias="projectName", max_length=80)
    type: TaskType = TaskType.plan
    status: TaskStatus = TaskStatus.todo
    priority: Priority = Priority.medium
    work_date: date = Field(alias="workDate")
    start_date: date | None = Field(default=None, alias="startDate")
    due_date: date | None = Field(default=None, alias="dueDate")
    next_action_date: date | None = Field(default=None, alias="nextActionDate")
    note: str | None = Field(default=None, max_length=2000)

    model_config = {"populate_by_name": True}


class TaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    project_id: str | None = Field(default=None, alias="projectId")
    type: TaskType | None = None
    status: TaskStatus | None = None
    priority: Priority | None = None
    work_date: date | None = Field(default=None, alias="workDate")
    start_date: date | None = Field(default=None, alias="startDate")
    due_date: date | None = Field(default=None, alias="dueDate")
    next_action_date: date | None = Field(default=None, alias="nextActionDate")
    note: str | None = Field(default=None, max_length=2000)

    model_config = {"populate_by_name": True}


class TaskOut(BaseModel):
    id: str
    title: str
    project_id: str
    project_name: str
    type: TaskType
    status: TaskStatus
    priority: Priority
    work_date: date
    start_date: date | None
    due_date: date | None
    next_action_date: date
    completed_at: datetime | None
    note: str | None
    source_log_id: str | None
    created_at: datetime
    updated_at: datetime
