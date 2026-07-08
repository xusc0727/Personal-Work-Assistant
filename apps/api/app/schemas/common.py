from typing import Any

from pydantic import BaseModel


class ApiError(BaseModel):
    code: str
    message: str


class ApiResponse(BaseModel):
    data: Any = None
    error: ApiError | None = None


def ok(data: Any = None) -> dict[str, Any]:
    return {"data": data, "error": None}
