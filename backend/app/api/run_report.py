from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Answer, AnswerAnalysis, Project, Question, QuestionSet, Run
from app.pipeline.report import ReportMeta, RunReport, calculate_report, report_sample

from .dependencies import require_project
from .profile_data import analysis_context


class ReportProject(BaseModel):
    id: str
    brand: str
    site_url: str
    industry: str


class ReportResponseMeta(ReportMeta):
    platforms_list: list[str]
    project: ReportProject


class ReportResponse(RunReport):
    meta: ReportResponseMeta


def project_for_run(db: Session, run: Run) -> Project:
    question_set = db.get(QuestionSet, run.question_set_id)
    return require_project(db, question_set.project_id)


def answer_rows(db: Session, run: Run):
    return db.execute(
        select(Answer, Question, AnswerAnalysis)
        .join(Question, Question.id == Answer.question_id)
        .outerjoin(AnswerAnalysis, AnswerAnalysis.answer_id == Answer.id)
        .where(Answer.run_id == run.id)
        .order_by(Question.position, Question.id, Answer.platform, Answer.sample)
    )


def load_report(db: Session, run: Run, project: Project) -> ReportResponse:
    context = analysis_context(project)
    question_count = db.scalar(
        select(func.count()).select_from(Question).where(Question.question_set_id == run.question_set_id)
    )
    samples = [
        report_sample(
            answer.platform, question.stage, answer.text,
            tuple(citation["url"] for citation in answer.citations), answer.raw.get("mock") is True, context,
            mentioned=analysis.mentioned if analysis else None,
            rank=analysis.rank if analysis else None,
            own_site_cited=analysis.own_site_cited if analysis else None,
            sentiment=analysis.sentiment if analysis else None,
            accuracy=analysis.accuracy if analysis else {},
        )
        for answer, question, analysis in answer_rows(db, run)
    ]
    report = calculate_report(
        samples, platforms=run.platforms, question_count=question_count, samples_per_question=run.samples,
        competitor_names=list(context.competitor_matcher.patterns),
    )
    return ReportResponse(
        **report.model_dump(exclude={"meta"}),
        meta=ReportResponseMeta(
            **report.meta.model_dump(), platforms_list=run.platforms,
            project=ReportProject(
                id=project.id, brand=context.brand, site_url=project.site_url, industry=project.industry,
            ),
        ),
    )
