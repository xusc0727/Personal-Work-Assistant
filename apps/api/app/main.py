from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import SQLAlchemyError

from app.api.projects import router as projects_router
from app.api.reports import router as reports_router
from app.api.settings import router as settings_router
from app.api.task_progresses import router as task_progresses_router
from app.api.tasks import router as tasks_router
from app.api.worklogs import router as worklogs_router
from app.core.config import get_settings

settings = get_settings()

app = FastAPI(title=settings.app_name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"data": None, "error": {"code": "VALIDATION_ERROR", "message": str(exc)}},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(_: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"data": None, "error": {"code": "REQUEST_ERROR", "message": exc.detail}},
    )


@app.exception_handler(SQLAlchemyError)
async def database_exception_handler(_: Request, exc: SQLAlchemyError):
    return JSONResponse(
        status_code=500,
        content={
            "data": None,
            "error": {
                "code": "DATABASE_ERROR",
                "message": f"数据库连接或查询失败：{exc}",
            },
        },
    )


@app.exception_handler(Exception)
async def generic_exception_handler(_: Request, exc: Exception):
    status_code = getattr(exc, "status_code", 500)
    detail = getattr(exc, "detail", "服务暂时不可用")
    if not isinstance(detail, str):
        detail = str(detail)
    return JSONResponse(
        status_code=status_code,
        content={
            "data": None,
            "error": {"code": "INTERNAL_ERROR" if status_code >= 500 else "REQUEST_ERROR", "message": detail},
        },
    )


@app.get("/api/health")
def health():
    return {"data": {"status": "ok"}, "error": None}


app.include_router(projects_router)
app.include_router(tasks_router)
app.include_router(task_progresses_router)
app.include_router(worklogs_router)
app.include_router(reports_router)
app.include_router(settings_router)
