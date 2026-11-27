from dataclasses import replace
from datetime import UTC, datetime

from fastapi import APIRouter
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.models import Plan, Question, QuestionSet, Run
from app.pipeline.llm import JsonObject, MockLLM
from app.pipeline.plan_evidence import AccuracyIssue, DetectionEvidence, collect_signals, display_evidence
from app.pipeline.plan_gen import Correction, OptimizationPlan, PlanInput, PlanTargets, generate_plan, mock_plan
from app.pipeline.question_gen import Stage
from app.pipeline.report import RunReport
from app.pipeline.site_audit import audit_site, cited_site_pages
from app.providers import ProviderError

from .dependencies import Database, LLMs, api_error, require_project, require_run
from .profile_data import analysis_context
from .projects import utc_time
from .run_report import answer_rows, load_report, project_for_run

router = APIRouter(tags=["plans"])


class QuestionReference(BaseModel):
    id: str
    text: str
    stage: str
    platforms_missing: list[str]
    competitors_mentioned: list[str]


class SummaryBasis(BaseModel):
    questions: int
    platforms: int
    samples: int
    answers: int
    score: int


class PlanQuestion(BaseModel):
    text: str
    stage: Stage


class PlanCorrection(Correction):
    stated: list[str]


class PlanResponse(OptimizationPlan):
    id: str
    project_id: str
    run_id: str
    brand_name: str
    site_url: str
    industry: str
    generated_at: str
    is_sample: bool
    summary_basis: SummaryBasis
    question_refs: dict[str, QuestionReference]
    questions: dict[str, PlanQuestion]
    corrections: list[PlanCorrection]


class ComparedRun(BaseModel):
    run_id: str
    label: str
    tested_at: datetime
    score: int
    mention_rate: float
    citation_rate: float | None
    sov: float
    accuracy_rate: float


class PlatformComparison(BaseModel):
    platform: str
    before_mention_rate: float | None
    after_mention_rate: float | None
    before_citation_rate: float | None
    after_citation_rate: float | None


class RetestComparison(BaseModel):
    project_id: str
    is_sample: bool
    before: ComparedRun
    after: ComparedRun
    targets: PlanTargets | None
    by_platform: list[PlatformComparison]
    completed_actions_summary: list[str]


def _run_evidence(db: Database, run: Run) -> list[DetectionEvidence]:
    return [
        DetectionEvidence(
            question.id, question.text, question.stage, answer.platform, answer.text,
            analysis.mentioned if analysis else None,
            tuple(citation["url"] for citation in answer.citations),
            analysis.accuracy if analysis else {},
        )
        for answer, question, analysis in answer_rows(db, run)
    ]


def _plan_questions(db: Database, run: Run) -> dict[str, PlanQuestion]:
    rows = db.execute(
        select(Question.id, Question.text, Question.stage)
        .where(Question.question_set_id == run.question_set_id)
        .order_by(Question.position, Question.id)
    )
    return {row.id: PlanQuestion(text=row.text, stage=row.stage) for row in rows}


def _add_stated(corrections: list[JsonObject], issues: list[AccuracyIssue]) -> list[JsonObject]:
    stated_by_fact = {issue.fact: sorted(issue.observations) for issue in issues}
    return [
        {**item, "stated": item.get("stated", stated_by_fact.get(item["fact"], []))}
        for item in corrections
    ]


def _saved_plan_response(db: Database, run: Run, saved: Plan) -> PlanResponse:
    data = dict(saved.data)
    if "questions" not in data:
        data["questions"] = _plan_questions(db, run)
    if any("stated" not in item for item in data["corrections"]):
        # Use the facts recorded by the plan even if the project profile has since changed.
        facts = {item["fact"]: item["correct"] for item in data["corrections"]}
        context = replace(analysis_context(project_for_run(db, run)), facts=facts)
        _, issues = collect_signals(_run_evidence(db, run), context)
        data["corrections"] = _add_stated(data["corrections"], issues)
    result = PlanResponse.model_validate(data)
    questions = {qid: question.text for qid, question in result.questions.items()}
    for gap in result.gaps:
        gap.evidence = display_evidence(gap.evidence, questions)
    for item in [*result.onsite, *result.offsite, *result.corrections]:
        item.reason = display_evidence(item.reason, questions)
    return result


@router.post("/runs/{run_id}/plan")
async def create_plan(run_id: str, db: Database, llms: LLMs) -> PlanResponse:
    run = require_run(db, run_id)
    if run.status != "done":
        raise api_error(409, "plan_not_ready", "完成检测后可生成方案")
    existing = db.get(Plan, run_id)
    if existing is not None:
        return _saved_plan_response(db, run, existing)

    project = project_for_run(db, run)
    context = analysis_context(project)
    report = load_report(db, run, project)
    if not report.meta.answers:
        raise api_error(409, "plan_not_ready", "此检测没有回答，无法生成方案")
    evidence = _run_evidence(db, run)
    questions = _plan_questions(db, run)
    gaps, issues = collect_signals(evidence, context)
    site_url, project_id, industry = project.site_url, project.id, project.industry
    profile = project.profile or {
        "brand": context.brand, "industry": industry, "products": project.products, "aliases": context.aliases,
    }
    citations = cited_site_pages(site_url, [list(item.citation_urls) for item in evidence])
    db.rollback()
    try:
        audit = await audit_site(site_url, citations)
    except ValueError as exc:
        raise api_error(422, "invalid_site_url", "官网地址无法用于站内检测") from exc
    data = PlanInput(profile, report, gaps, audit, issues, context.own_domain)
    try:
        llm = llms(lambda: mock_plan(data))
        plan = await generate_plan(llm, data)
    except ProviderError as exc:
        raise api_error(502, "provider_unavailable", str(exc)) from exc
    except ValueError as exc:
        raise api_error(502, "invalid_plan", "模型未能生成证据充分的优化方案") from exc

    meta = report.meta
    refs = {
        qid: QuestionReference(
            id=qid, text=gap.text, stage=gap.stage, platforms_missing=sorted(gap.platform_competitors),
            competitors_mentioned=sorted({name for names in gap.platform_competitors.values() for name in names}),
        )
        for qid, gap in gaps.items()
    }
    correction_questions = data.accuracy_questions()
    for item in evidence:
        if item.question_id in correction_questions and item.question_id not in refs:
            refs[item.question_id] = QuestionReference(
                id=item.question_id, text=item.question, stage=item.stage,
                platforms_missing=[], competitors_mentioned=[],
            )
    response_data = plan.model_dump()
    response_data["corrections"] = _add_stated(response_data["corrections"], issues)
    result = PlanResponse(
        **response_data, id=run_id, project_id=project_id, run_id=run_id, brand_name=context.brand,
        site_url=site_url, industry=industry, generated_at=datetime.now(UTC).isoformat(),
        is_sample=meta.collected_via != "official API" or isinstance(llm, MockLLM),
        summary_basis=SummaryBasis(
            questions=meta.questions, platforms=meta.platforms, samples=meta.samples,
            answers=meta.answers, score=report.score,
        ),
        question_refs=refs,
        questions=questions,
    )
    db.add(Plan(run_id=run_id, data=result.model_dump(mode="json")))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.get(Plan, run_id)
        if existing is None:
            raise
        return _saved_plan_response(db, run, existing)
    return result


def _snapshot(run: Run, report: RunReport, label: str) -> ComparedRun:
    return ComparedRun(
        run_id=run.id, label=label, tested_at=utc_time(run.created_at), score=report.score,
        mention_rate=report.metrics.mention_rate, citation_rate=report.metrics.citation_rate,
        sov=report.metrics.sov, accuracy_rate=report.metrics.accuracy_rate,
    )


@router.get("/projects/{project_id}/compare")
def compare_runs(project_id: str, before: str, after: str, db: Database) -> RetestComparison:
    project = require_project(db, project_id)
    if before == after:
        raise api_error(422, "same_run", "请选择两次不同的检测")
    runs = {
        run.id: run for run in db.scalars(
            select(Run).join(QuestionSet, QuestionSet.id == Run.question_set_id)
            .where(QuestionSet.project_id == project_id, Run.id.in_([before, after]))
        )
    }
    if len(runs) != 2:
        raise api_error(404, "run_not_found", "项目下未找到两次检测")
    baseline, retest = runs[before], runs[after]
    if baseline.status != "done" or retest.status != "done":
        raise api_error(409, "comparison_not_ready", "两次检测完成后可查看复测对比")

    first = load_report(db, baseline, project)
    second = load_report(db, retest, project)
    platforms = []
    for platform in dict.fromkeys([*baseline.platforms, *retest.platforms]):
        from_metrics, to_metrics = first.by_platform.get(platform), second.by_platform.get(platform)
        platforms.append(PlatformComparison(
            platform=platform,
            before_mention_rate=from_metrics.mention_rate if from_metrics else None,
            after_mention_rate=to_metrics.mention_rate if to_metrics else None,
            before_citation_rate=from_metrics.citation_rate if from_metrics else None,
            after_citation_rate=to_metrics.citation_rate if to_metrics else None,
        ))
    plan = db.get(Plan, before)
    english = project.locale.lower().startswith("en")
    return RetestComparison(
        project_id=project_id, is_sample=any(r.meta.collected_via != "official API" for r in (first, second)),
        before=_snapshot(baseline, first, "Baseline" if english else "基线检测"),
        after=_snapshot(retest, second, "Retest" if english else "复测"),
        targets=PlanTargets.model_validate(plan.data["targets"]) if plan else None,
        by_platform=platforms,
        completed_actions_summary=[],
    )
