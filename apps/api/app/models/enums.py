from enum import StrEnum


class ProjectStatus(StrEnum):
    active = "active"
    paused = "paused"
    done = "done"
    archived = "archived"


class TaskType(StrEnum):
    plan = "plan"
    progress = "progress"
    issue = "issue"
    meeting = "meeting"
    temporary = "temporary"


class TaskStatus(StrEnum):
    todo = "todo"
    doing = "doing"
    done = "done"
    blocked = "blocked"
    cancelled = "cancelled"


class Priority(StrEnum):
    low = "low"
    medium = "medium"
    high = "high"


class ReportType(StrEnum):
    daily = "daily"
    weekly = "weekly"
