import json
import re
from datetime import date, timedelta

from openai import OpenAI

from app.core.config import get_settings
from app.models.entities import TaskProgress
from app.models.enums import Priority, ReportType, TaskStatus, TaskType
from app.schemas.worklog import TaskCandidate


def _load_json_content(content: str) -> dict | list:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?", "", text).strip()
        text = re.sub(r"```$", "", text).strip()
    return json.loads(text or "{}")


def _infer_status(text: str) -> TaskStatus:
    if any(word in text for word in ["完成", "已做", "搞定", "结束"]):
        return TaskStatus.done
    if any(word in text for word in ["阻塞", "卡住", "风险", "问题", "缺少"]):
        return TaskStatus.blocked
    if any(word in text for word in ["推进", "进行", "处理中", "梳理"]):
        return TaskStatus.doing
    return TaskStatus.todo


def _infer_type(text: str) -> TaskType:
    if any(word in text for word in ["会议", "沟通", "同步"]):
        return TaskType.meeting
    if any(word in text for word in ["阻塞", "问题", "风险", "缺少"]):
        return TaskType.issue
    if any(word in text for word in ["完成", "进展", "推进"]):
        return TaskType.progress
    if any(word in text for word in ["临时", "突然"]):
        return TaskType.temporary
    return TaskType.plan


def _infer_due_date(text: str, work_date: date) -> date | None:
    if not any(word in text for word in ["截止", "最晚", "之前", "前完成", "前提交", "前交付"]):
        return None
    if "今天" in text:
        return work_date
    if "明天" in text:
        return work_date + timedelta(days=1)
    if "后天" in text:
        return work_date + timedelta(days=2)

    month_day = re.search(r"(\d{1,2})月(\d{1,2})日?", text)
    if month_day:
        try:
            return date(work_date.year, int(month_day.group(1)), int(month_day.group(2)))
        except ValueError:
            return None
    numeric_day = re.search(r"(\d{1,2})[/-](\d{1,2})", text)
    if numeric_day:
        try:
            return date(work_date.year, int(numeric_day.group(1)), int(numeric_day.group(2)))
        except ValueError:
            return None

    weekday = re.search(r"(本周|下周)([一二三四五六日天])", text)
    if weekday:
        weekday_index = {"一": 0, "二": 1, "三": 2, "四": 3, "五": 4, "六": 5, "日": 6, "天": 6}
        monday = work_date - timedelta(days=work_date.weekday())
        offset = 7 if weekday.group(1) == "下周" else 0
        return monday + timedelta(days=offset + weekday_index[weekday.group(2)])
    return None


def heuristic_parse_worklog(raw_input: str, work_date: date) -> list[TaskCandidate]:
    parts = [
        item.strip(" -\n\t，。；;")
        for item in re.split(r"[\n；;。]|(?:\d+[\.、])", raw_input)
        if item.strip(" -\n\t，。；;")
    ]
    if not parts:
        parts = [raw_input.strip()]

    candidates: list[TaskCandidate] = []
    for part in parts[:12]:
        title = re.sub(r"^(今天|今日|明天|下午|上午|计划|更新|会议纪要|邮件|工作记录|备忘)[:：]?", "", part).strip()
        if not title or title in {"会议纪要", "邮件", "工作记录", "备忘"}:
            continue
        if len(title) > 120:
            title = title[:117] + "..."
        candidates.append(
            TaskCandidate(
                title=title,
                projectName="未归类",
                type=_infer_type(part),
                status=_infer_status(part),
                priority=Priority.medium,
                workDate=work_date,
                dueDate=_infer_due_date(part, work_date),
                nextActionDate=work_date,
                note=part,
            )
        )
    return candidates


def parse_worklog(raw_input: str, work_date: date) -> list[TaskCandidate]:
    settings = get_settings()
    if not settings.openai_api_key:
        return heuristic_parse_worklog(raw_input, work_date)

    client = OpenAI(api_key=settings.openai_api_key, base_url=settings.openai_base_url or None)
    response = client.chat.completions.create(
        model=settings.openai_model,
        temperature=0.1,
        messages=[
            {
                "role": "system",
                "content": (
                    "你是个人工作助手的信息抽取器。只输出 JSON，不要 Markdown。"
                    "用户可能输入一大段会议纪要、邮件、聊天记录或工作备忘。"
                    "请拆解出多个可执行任务候选项，而不是把整段文本压成一条。"
                    "重点抽取行动项、后续跟进、待确认事项、风险问题、明确完成事项和计划事项。"
                    "每条候选任务标题必须短而明确，避免照抄整段原文；上下文放入 note。"
                    "不要编造用户没提到的信息。项目不明确时使用“未归类”。"
                    "当原文出现截止、最晚完成、某日之前、本周/下周某日等时间承诺时，提取 dueDate。"
                    "nextActionDate 是下一次需要推进的日期；没有明确安排时使用 workDate。"
                    "如果原文没有任何可执行事项，返回空 candidates。"
                ),
            },
            {
                "role": "user",
                "content": json.dumps(
                    {
                        "rawInput": raw_input,
                        "workDate": work_date.isoformat(),
                        "schema": {
                            "candidates": [
                                {
                                    "title": "string",
                                    "projectName": "string",
                                    "type": "plan|progress|issue|meeting|temporary",
                                    "status": "todo|doing|done|blocked|cancelled",
                                    "priority": "low|medium|high",
                                    "workDate": "YYYY-MM-DD",
                                    "startDate": "YYYY-MM-DD|null",
                                    "dueDate": "YYYY-MM-DD|null",
                                    "nextActionDate": "YYYY-MM-DD|null",
                                    "note": "string",
                                }
                            ]
                        },
                    },
                    ensure_ascii=False,
                ),
            },
        ],
    )
    try:
        payload = _load_json_content(response.choices[0].message.content or "{}")
        if isinstance(payload, list):
            candidates_payload = payload
        else:
            candidates_payload = payload.get("candidates", [])
        return [TaskCandidate.model_validate(item) for item in candidates_payload]
    except Exception:
        return heuristic_parse_worklog(raw_input, work_date)


def _progress_summaries(progresses: list[TaskProgress]) -> list[tuple[TaskProgress, str, TaskStatus]]:
    grouped: dict[str, list[TaskProgress]] = {}
    for progress in progresses:
        grouped.setdefault(progress.task_id, []).append(progress)

    summaries: list[tuple[TaskProgress, str, TaskStatus]] = []
    for entries in grouped.values():
        entries.sort(key=lambda item: (item.progress_date, item.created_at))
        latest = entries[-1]
        status = latest.status_after or latest.task.status
        content = "；".join(entry.content for entry in entries)
        summaries.append((latest, content, status))
    return summaries


def _fallback_report_content(report_type: ReportType, start: date, end: date, progresses: list[TaskProgress]) -> str:
    summaries = _progress_summaries(progresses)
    done = [item for item in summaries if item[2] == TaskStatus.done]
    progress = [item for item in summaries if item[2] in {TaskStatus.doing, TaskStatus.todo}]
    risks = [item for item in summaries if item[2] == TaskStatus.blocked]

    if report_type == ReportType.daily:
        title = "今日日报"
        next_title = "明日计划"
    else:
        title = "本周周报"
        next_title = "下周计划"

    def lines(items: list[tuple[TaskProgress, str, TaskStatus]]) -> str:
        if not items:
            return "- 暂无"
        return "\n".join(f"- [{item.task.project.name}] {item.task.title}：{content}" for item, content, _ in items)

    next_date = end + timedelta(days=1)
    next_steps = [
        item
        for item in summaries
        if item[2] not in {TaskStatus.done, TaskStatus.cancelled}
        and item[0].next_action_date == next_date
    ]

    return "\n\n".join(
        [
            f"## {title}",
            f"### {'今日完成' if report_type == ReportType.daily else '本周重点完成'}\n{lines(done)}",
            f"### {'今日进展' if report_type == ReportType.daily else '各项目进展'}\n{lines(progress)}",
            f"### 问题与风险\n{lines(risks)}",
            f"### {next_title}\n{lines(next_steps)}",
            f"\n> 数据范围：{start.isoformat()} 至 {end.isoformat()}",
        ]
    )


def generate_report_content(report_type: ReportType, start: date, end: date, progresses: list[TaskProgress]) -> str:
    settings = get_settings()
    if not settings.openai_api_key:
        return _fallback_report_content(report_type, start, end, progresses)

    progress_payload = [
        {
            "task": progress.task.title,
            "project": progress.task.project.name,
            "type": progress.task.type,
            "progressDate": progress.progress_date.isoformat(),
            "content": progress.content,
            "statusAfter": progress.status_after,
            "nextActionDate": progress.next_action_date.isoformat() if progress.next_action_date else None,
        }
        for progress in progresses
    ]
    report_name = "日报" if report_type == ReportType.daily else "周报"
    client = OpenAI(api_key=settings.openai_api_key, base_url=settings.openai_base_url or None)
    response = client.chat.completions.create(
        model=settings.openai_model,
        temperature=0.2,
        messages=[
            {
                "role": "system",
                "content": (
                    "你是个人工作助手的报告生成器。只基于用户提供的任务数据生成 Markdown，"
                    "日报和周报只总结 progressEntries 中出现的任务进度，不要重复未记录当天进展的历史任务。"
                    "不要编造不存在的项目、任务、进展、风险或计划。空分类可以省略。"
                ),
            },
            {
                "role": "user",
                "content": json.dumps(
                    {
                        "reportType": report_name,
                        "dateRange": {"start": start.isoformat(), "end": end.isoformat()},
                        "sections": (
                            ["今日完成", "今日进展", "问题与风险", "明日计划"]
                            if report_type == ReportType.daily
                            else ["本周重点完成", "各项目进展", "问题与风险", "下周计划"]
                        ),
                        "progressEntries": progress_payload,
                    },
                    ensure_ascii=False,
                ),
            },
        ],
    )
    content = response.choices[0].message.content or ""
    return content.strip() or _fallback_report_content(report_type, start, end, progresses)
