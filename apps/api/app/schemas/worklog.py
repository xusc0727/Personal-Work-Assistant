from datetime import date
from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import Priority, TaskStatus, TaskType
from app.schemas.task import TaskCreate


class ParseWorkLogRequest(BaseModel):
    raw_input: str = Field(min_length=2, max_length=10000, alias="rawInput")
    work_date: date = Field(alias="workDate")

    model_config = {"populate_by_name": True}


class TaskCandidate(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    project_name: str = Field(default="未归类", alias="projectName")
    type: TaskType = TaskType.plan
    status: TaskStatus = TaskStatus.todo
    priority: Priority = Priority.medium
    work_date: date = Field(alias="workDate")
    start_date: date | None = Field(default=None, alias="startDate")
    due_date: date | None = Field(default=None, alias="dueDate")
    next_action_date: date | None = Field(default=None, alias="nextActionDate")
    note: str | None = Field(default=None, max_length=2000)

    model_config = {"populate_by_name": True}


class ParseWorkLogResponse(BaseModel):
    candidates: list[TaskCandidate]


class WorkLogCreate(BaseModel):
    raw_input: str = Field(min_length=1, max_length=10000, alias="rawInput")
    work_date: date = Field(alias="workDate")
    tasks: list[TaskCreate]

    model_config = {"populate_by_name": True}


class WorkLogSaveResponse(BaseModel):
    work_log_id: str = Field(alias="workLogId")
    task_ids: list[str] = Field(alias="taskIds")

    model_config = {"populate_by_name": True}


class WorkLogOut(BaseModel):
    id: str
    raw_input: str
    work_date: date
    parsed_task_ids: list[str] | None
    created_at: datetime

    model_config = {"from_attributes": True}
