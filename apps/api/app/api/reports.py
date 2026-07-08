from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.database import get_db
from app.models.entities import Report, Task
from app.models.enums import ReportType
from app.schemas.common import ok
from app.schemas.report import GeneratedReport, ReportCreate, ReportGenerateRequest, ReportOut, ReportUpdate
from app.services.ai import generate_report_content

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post("/generate")
def generate_report(payload: ReportGenerateRequest, db: Session = Depends(get_db)):
    tasks = db.scalars(
        select(Task)
        .options(joinedload(Task.project))
        .where(Task.work_date >= payload.start_date, Task.work_date <= payload.end_date)
        .order_by(Task.project_id, Task.work_date)
    ).all()
    if not tasks:
        raise HTTPException(status_code=400, detail="没有可生成报告的数据")
    title = (
        f"{payload.start_date.isoformat()} 日报"
        if payload.type == ReportType.daily
        else f"{payload.start_date.isoformat()} 至 {payload.end_date.isoformat()} 周报"
    )
    content = generate_report_content(payload.type, payload.start_date, payload.end_date, tasks)
    return ok(GeneratedReport(title=title, content=content).model_dump())


@router.post("")
def create_report(payload: ReportCreate, db: Session = Depends(get_db)):
    report = Report(**payload.model_dump())
    db.add(report)
    db.commit()
    db.refresh(report)
    return ok(ReportOut.model_validate(report).model_dump())


@router.get("")
def list_reports(
    type: ReportType | None = None,
    start_date: date | None = Query(default=None, alias="startDate"),
    end_date: date | None = Query(default=None, alias="endDate"),
    db: Session = Depends(get_db),
):
    stmt = select(Report)
    if type:
        stmt = stmt.where(Report.type == type)
    if start_date:
        stmt = stmt.where(Report.start_date >= start_date)
    if end_date:
        stmt = stmt.where(Report.end_date <= end_date)
    reports = db.scalars(stmt.order_by(Report.created_at.desc())).all()
    return ok([ReportOut.model_validate(report).model_dump() for report in reports])


@router.get("/{report_id}")
def get_report(report_id: str, db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    return ok(ReportOut.model_validate(report).model_dump())


@router.patch("/{report_id}")
def update_report(report_id: str, payload: ReportUpdate, db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(report, field, value)
    db.commit()
    db.refresh(report)
    return ok(ReportOut.model_validate(report).model_dump())


@router.delete("/{report_id}")
def delete_report(report_id: str, db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if not report:
        raise HTTPException(status_code=404, detail="报告不存在")
    db.delete(report)
    db.commit()
    return ok({"deleted": True})
