import unicodedata
from datetime import UTC, datetime
from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, Field, HttpUrl, PositiveInt, StrictBool, ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Project, Question, QuestionSet
from app.pipeline.brand_profile import NonEmptyText, generate_brand_profile
from app.pipeline.competitor_matching import Competitor, CompetitorMatcher
from app.pipeline.crawl import crawl_site
from app.pipeline.question_gen import Stage, generate_questions
from app.providers import ProviderError

from .dependencies import Database, LLMs, api_error, require_project
from .profile_data import (
    ProfileFields,
    mock_profile,
    mock_questions,
    pipeline_profile,
    profile_response,
    update_profile,
)

router = APIRouter(tags=["projects"])


class ProjectInput(BaseModel):
    site_url: HttpUrl
    industry: NonEmptyText
    products: list[NonEmptyText] = Field(min_length=1)
    aliases: list[NonEmptyText] = Field(default_factory=list)
    competitors: list[NonEmptyText | Competitor] = Field(default_factory=list)
    locale: Annotated[NonEmptyText, Field(max_length=35)] = "zh-CN"


class ProjectResult(ProjectInput):
    id: str
    profile: ProfileFields | None
    created_at: datetime


class QuestionInput(BaseModel):
    text: NonEmptyText
    stage: Stage
    persona: str = ""
    branded: StrictBool = False


class QuestionResult(QuestionInput):
    id: str


class QuestionReplacement(BaseModel):
    questions: list[QuestionInput]


class QuestionList(BaseModel):
    questions: list[QuestionResult]


class QuestionGeneration(BaseModel):
    per_stage: PositiveInt = 5
    branded_ratio: Annotated[float, Field(gt=0, le=0.2)] = 0.2


def utc_time(value: datetime) -> datetime:
    return value.replace(tzinfo=UTC) if value.tzinfo is None else value


def current_question_set(db: Session, project_id: str) -> QuestionSet | None:
    return db.scalar(
        select(QuestionSet).where(QuestionSet.project_id == project_id)
        .order_by(QuestionSet.created_at.desc(), QuestionSet.id.desc()).limit(1)
    )


def _question_result(row: Question) -> QuestionResult:
    return QuestionResult(
        id=row.id, text=row.text, stage=row.stage, persona=row.persona, branded=row.branded,
    )


def _replace_questions(db: Session, project_id: str, questions: list[QuestionInput]) -> QuestionList:
    # Existing runs keep referring to their original question set.
    question_set = QuestionSet(project_id=project_id)
    db.add(question_set)
    db.flush()
    rows = [
        Question(question_set_id=question_set.id, position=position, **item.model_dump())
        for position, item in enumerate(questions)
    ]
    db.add_all(rows)
    db.flush()
    result = QuestionList(questions=[_question_result(row) for row in rows])
    db.commit()
    return result


@router.post("/projects", status_code=201)
def create_project(body: ProjectInput, db: Database) -> ProjectResult:
    project = Project(**body.model_dump(mode="json"))
    db.add(project)
    db.flush()
    result = ProjectResult(
        **body.model_dump(), id=project.id, profile=None, created_at=utc_time(project.created_at),
    )
    db.commit()
    return result


@router.post("/projects/{project_id}/profile")
async def create_profile(project_id: str, db: Database, llms: LLMs) -> ProfileFields:
    project = require_project(db, project_id)
    db.expunge(project)
    db.rollback()
    try:
        pages = await crawl_site(project.site_url)
    except ValueError as exc:
        raise api_error(422, "invalid_site_url", "官网地址无法用于抓取") from exc
    if not pages:
        raise api_error(422, "site_unavailable", "无法抓取官网首页")
    try:
        profile = await generate_brand_profile(
            llms(lambda: mock_profile(project)),
            site_url=project.site_url, industry=project.industry,
            products=project.products, aliases=project.aliases, pages=pages,
        )
    except ProviderError as exc:
        raise api_error(502, "provider_unavailable", str(exc)) from exc
    except ValueError as exc:
        raise api_error(502, "invalid_profile", "品牌画像生成失败，模型输出格式无效") from exc
    stored = require_project(db, project_id)
    stored.profile = profile.model_dump()
    result = profile_response(stored.profile)
    db.commit()
    return result


@router.put("/projects/{project_id}/profile")
def edit_profile(project_id: str, body: ProfileFields, db: Database) -> ProfileFields:
    project = require_project(db, project_id)
    try:
        project.profile = update_profile(project, body)
    except ValidationError as exc:
        fields = "、".join(dict.fromkeys(str(error["loc"][0]) for error in exc.errors()))
        raise api_error(422, "invalid_profile", f"品牌画像字段不符合要求（{fields}）") from None
    result = profile_response(project.profile)
    db.commit()
    return result


@router.get("/projects/{project_id}/questions")
def read_questions(project_id: str, db: Database) -> QuestionList:
    require_project(db, project_id)
    question_set = current_question_set(db, project_id)
    if question_set is None:
        return QuestionList(questions=[])
    rows = db.scalars(
        select(Question).where(Question.question_set_id == question_set.id)
        .order_by(Question.position, Question.id)
    )
    return QuestionList(questions=[_question_result(row) for row in rows])


@router.put("/projects/{project_id}/questions")
def replace_questions(project_id: str, body: QuestionReplacement, db: Database) -> QuestionList:
    require_project(db, project_id)
    unique: dict[str, QuestionInput] = {}
    for question in body.questions:
        normalized = unicodedata.normalize("NFKC", question.text).casefold()
        key = "".join(character for character in normalized if character.isalnum()) or normalized
        unique.setdefault(key, question)
    return _replace_questions(db, project_id, list(unique.values()))


@router.post("/projects/{project_id}/questions:generate")
async def create_questions(
    project_id: str, body: QuestionGeneration, db: Database, llms: LLMs,
) -> QuestionList:
    project = require_project(db, project_id)
    if project.profile is None:
        raise api_error(409, "profile_required", "请先生成或填写品牌画像")
    db.expunge(project)
    db.rollback()
    profile = pipeline_profile(project)
    competitors = CompetitorMatcher.build(project.competitors).competitors
    try:
        generated = await generate_questions(
            llms(lambda: mock_questions(profile, body.per_stage, body.branded_ratio)),
            profile=profile, industry=project.industry,
            competitors=[name for competitor in competitors for name in (competitor.name, *competitor.aliases)],
            per_stage=body.per_stage, branded_ratio=body.branded_ratio, locale=project.locale,
        )
    except ProviderError as exc:
        raise api_error(502, "provider_unavailable", str(exc)) from exc
    except ValueError as exc:
        raise api_error(502, "invalid_questions", "模型未能生成符合要求的问题集") from exc
    persona_names = {persona.id: persona.name for persona in generated.personas}
    return _replace_questions(db, project_id, [
        QuestionInput(
            text=item.text, stage=item.stage, persona=persona_names[item.persona_id],
            branded=item.branded,
        )
        for item in generated.questions
    ])
