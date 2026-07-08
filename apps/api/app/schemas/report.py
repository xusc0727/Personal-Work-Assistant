from datetime import date, datetime

from pydantic import BaseModel, Field, model_validator

from app.models.enums import ReportType


class ReportGenerateRequest(BaseModel):
    type: ReportType
    start_date: date = Field(alias="startDate")
    end_date: date = Field(alias="endDate")

    model_config = {"populate_by_name": True}

    @model_validator(mode="after")
    def validate_range(self) -> "ReportGenerateRequest":
        if self.end_date < self.start_date:
            raise ValueError("结束日期不能早于开始日期")
        if self.type == ReportType.daily and self.start_date != self.end_date:
            raise ValueError("日报要求开始日期等于结束日期")
        if (self.end_date - self.start_date).days > 30:
            raise ValueError("日期范围最长支持 31 天")
        return self


class GeneratedReport(BaseModel):
    title: str
    content: str


class ReportCreate(BaseModel):
    type: ReportType
    start_date: date = Field(alias="startDate")
    end_date: date = Field(alias="endDate")
    title: str = Field(min_length=1, max_length=160)
    content: str = Field(min_length=1, max_length=50000)

    model_config = {"populate_by_name": True}


class ReportUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    content: str | None = Field(default=None, min_length=1, max_length=50000)


class ReportOut(BaseModel):
    id: str
    type: ReportType
    start_date: date
    end_date: date
    title: str
    content: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}
