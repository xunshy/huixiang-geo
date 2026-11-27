import asyncio
import re
from datetime import datetime
from typing import Annotated, Literal
from urllib.parse import quote, urlsplit

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field, PositiveInt
from sqlalchemy import func, select

from app.models import Answer, AnswerAnalysis, Project, Question, Run
from app.pipeline.answer_analysis import Sentiment, mock_analysis
from app.pipeline.question_gen import Stage
from app.pipeline.run_detection import ProviderFactory, SessionFactory, execute_run
from app.providers import Citation, ProviderError, live_enabled
from app.report_pdf import render_report_pdf

from .dependencies import (
    Database, LLMs, api_error, get_provider_factory, get_sessions, require_project, require_run,
)
from .plans import router as plan_router
from .profile_data import analysis_context
from .projects import current_question_set, utc_time
from .run_report import ReportResponse, load_report, project_for_run

router = APIRouter(tags=["runs"])
router.include_router(plan_router)
Platform = Literal["chatgpt", "perplexity", "deepseek", "gemini", "claude", "doubao", "kimi", "qwen", "yuanbao"]
Status = Literal["queued", "running", "done", "failed"]


class RunInput(BaseModel):
    platforms: list[Platform] = Field(min_length=1)
    samples: PositiveInt = 3


class QueuedRun(BaseModel):
    id: str
    status: Status = "queued"
    estimated_calls: int
    estimated_cost_usd: float


class Progress(BaseModel):
    done: int
    total: int


class RunResult(BaseModel):
    status: Status
    progress: Progress
    errors: list[str]


class CompetitorResult(BaseModel):
    name: str
    rank: int | None


class AccuracyResult(BaseModel):
    checked: bool
    ok: bool
    issues: list[str]


class AnalysisResult(BaseModel):
    mentioned: bool
    rank: int | None
    competitors: list[CompetitorResult]
    sentiment: Sentiment | None
    own_site_cited: bool
    accuracy: AccuracyResult
    rule_conflict: bool


class AnswerQuestion(BaseModel):
    text: str
    stage: Stage
    branded: bool


class AnswerResult(BaseModel):
    id: str
    question_id: str
    question: AnswerQuestion
    platform: Platform
    sample: int
    text: str
    citations: list[Citation]
    analysis: AnalysisResult | None
    created_at: datetime
    mock: bool


class AnswerList(BaseModel):
    items: list[AnswerResult]


@router.post("/projects/{project_id}/runs", status_code=202)
async def create_run(
    project_id: str, body: RunInput, request: Request, db: Database, llms: LLMs,
    sessions: Annotated[SessionFactory, Depends(get_sessions)],
    providers: Annotated[ProviderFactory, Depends(get_provider_factory)],
) -> QueuedRun:
    project = require_project(db, project_id)
    question_set = current_question_set(db, project_id)
    if question_set is None:
        raise api_error(409, "questions_required", "请先生成或填写问题集")
    count = db.scalar(
        select(func.count()).select_from(Question).where(Question.question_set_id == question_set.id)
    )
    if not count:
        raise api_error(409, "questions_required", "问题集不能为空")
    if len(set(body.platforms)) != len(body.platforms):
        raise api_error(422, "duplicate_platforms", "检测平台不能重复")
    try:
        llm = llms(mock_analysis)
    except ProviderError as exc:
        raise api_error(502, "provider_unavailable", str(exc)) from exc

    context = analysis_context(project)
    calls = count * len(body.platforms) * body.samples
    run = Run(
        question_set_id=question_set.id, platforms=body.platforms, samples=body.samples,
        progress_total=calls, status="queued",
    )
    db.add(run)
    db.flush()
    run_id = run.id
    db.commit()

    # The contract's example is the baseline estimate for live provider calls.
    cost = round(calls * (1.8 / 216), 2) if live_enabled() else 0.0
    tasks = request.app.state.run_tasks
    task = asyncio.create_task(
        execute_run(sessions, run_id, body.platforms, body.samples, context, providers, llm)
    )
    tasks.add(task)
    task.add_done_callback(tasks.discard)
    return QueuedRun(id=run_id, estimated_calls=calls, estimated_cost_usd=cost)


@router.get("/runs/{run_id}")
def read_run(run_id: str, db: Database) -> RunResult:
    run = require_run(db, run_id)
    return RunResult(
        status=run.status, progress=Progress(done=run.progress_done, total=run.progress_total),
        errors=[error.get("message", error.get("code", "")) for error in run.errors],
    )


def _finished_report(run_id: str, db: Database) -> tuple[Run, Project, ReportResponse]:
    run = require_run(db, run_id)
    if run.status in {"queued", "running"}:
        raise api_error(409, "report_not_ready", "检测完成后可查看报告")
    project = project_for_run(db, run)
    return run, project, load_report(db, run, project)


@router.get("/runs/{run_id}/report")
def read_report(run_id: str, db: Database) -> ReportResponse:
    _, _, report = _finished_report(run_id, db)
    return report


@router.get(
    "/runs/{run_id}/report.pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {"schema": {"type": "string", "format": "binary"}}}}},
)
def download_report_pdf(
    run_id: str, db: Database, locale: Literal["zh-CN", "en"] = "zh-CN",
) -> Response:
    run, project, report = _finished_report(run_id, db)
    pdf_project = {
        "profile": project.profile, "aliases": project.aliases,
        "site_url": project.site_url, "industry": project.industry,
    }
    brand = next((
        value.strip() for value in ((project.profile or {}).get("brand"), *project.aliases)
        if isinstance(value, str) and value.strip()
    ), urlsplit(project.site_url).hostname or "report")
    safe_brand = re.sub(r'[<>:"/\\|?*\x00-\x1f\x7f]+', "-", brand)[:80].strip(" .-") or "report"
    date = utc_time(run.created_at).date().isoformat()
    filename = f"{safe_brand}-{date}.pdf"
    fallback = filename if filename.isascii() else f"report-{date}.pdf"
    disposition = f"attachment; filename=\"{fallback}\"; filename*=UTF-8''{quote(filename, safe='')}"
    db.rollback()

    pdf = render_report_pdf(report.model_dump(mode="json"), pdf_project, locale)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": disposition})


def _analysis_result(row: AnswerAnalysis | None) -> AnalysisResult | None:
    if row is None:
        return None
    accuracy = row.accuracy
    issues = [
        issue if isinstance(issue, str) else f'{issue["fact"]}：应为 {issue["expected"]}，回答为 {issue["stated"]}'
        for issue in accuracy.get("issues", [])
    ]
    return AnalysisResult(
        mentioned=row.mentioned, rank=row.rank, competitors=row.competitors, sentiment=row.sentiment,
        own_site_cited=row.own_site_cited, rule_conflict=row.rule_conflict,
        accuracy=AccuracyResult(
            checked=accuracy.get("checked", accuracy.get("ok") is not None),
            ok=accuracy.get("ok") is True, issues=issues,
        ),
    )


@router.get("/runs/{run_id}/answers")
def read_answers(
    run_id: str, db: Database, platform: Platform | None = None, stage: Stage | None = None,
    mentioned: bool | None = None,
) -> AnswerList:
    require_run(db, run_id)
    query = (
        select(Answer, Question, AnswerAnalysis).join(Question, Question.id == Answer.question_id)
        .outerjoin(AnswerAnalysis, AnswerAnalysis.answer_id == Answer.id)
        .where(Answer.run_id == run_id)
        .order_by(Question.position, Question.id, Answer.platform, Answer.sample)
    )
    if platform is not None:
        query = query.where(Answer.platform == platform)
    if stage is not None:
        query = query.where(Question.stage == stage)
    if mentioned is not None:
        query = query.where(AnswerAnalysis.mentioned == mentioned)
    return AnswerList(items=[
        AnswerResult(
            id=row.id, question_id=row.question_id, platform=row.platform, sample=row.sample,
            question=AnswerQuestion(text=question.text, stage=question.stage, branded=question.branded),
            text=row.text, citations=row.citations, analysis=_analysis_result(analysis),
            created_at=utc_time(row.created_at), mock=row.raw.get("mock") is True,
        )
        for row, question, analysis in db.execute(query)
    ])
