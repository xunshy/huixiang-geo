from datetime import UTC, datetime
from functools import partial
from typing import Any
from uuid import uuid4

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base


def _identifier(prefix: str) -> str:
    return f"{prefix}_{uuid4().hex}"


def _now() -> datetime:
    return datetime.now(UTC)


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "prj"))
    site_url: Mapped[str] = mapped_column(Text)
    industry: Mapped[str] = mapped_column(Text)
    products: Mapped[list[str]] = mapped_column(JSON)
    aliases: Mapped[list[str]] = mapped_column(JSON, default=list)
    competitors: Mapped[list[str | dict[str, Any]]] = mapped_column(JSON, default=list)
    locale: Mapped[str] = mapped_column(String(35), default="zh-CN")
    profile: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class QuestionSet(Base):
    __tablename__ = "question_sets"

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "qs"))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Question(Base):
    __tablename__ = "questions"

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "q"))
    question_set_id: Mapped[str] = mapped_column(ForeignKey("question_sets.id"), index=True)
    text: Mapped[str] = mapped_column(Text)
    stage: Mapped[str] = mapped_column(String(32))
    persona: Mapped[str] = mapped_column(Text)
    branded: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(default=0, server_default="0")


class Run(Base):
    __tablename__ = "runs"

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "run"))
    question_set_id: Mapped[str] = mapped_column(ForeignKey("question_sets.id"), index=True)
    platforms: Mapped[list[str]] = mapped_column(JSON)
    samples: Mapped[int]
    status: Mapped[str] = mapped_column(String(16), default="queued")
    progress_done: Mapped[int] = mapped_column(default=0)
    progress_total: Mapped[int] = mapped_column(default=0)
    errors: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Answer(Base):
    __tablename__ = "answers"
    __table_args__ = (
        UniqueConstraint("run_id", "question_id", "platform", "sample", name="uq_answer_sample"),
    )

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "ans"))
    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id"))
    question_id: Mapped[str] = mapped_column(ForeignKey("questions.id"), index=True)
    platform: Mapped[str] = mapped_column(String(32))
    sample: Mapped[int]
    text: Mapped[str] = mapped_column(Text)
    citations: Mapped[list[dict[str, str]]] = mapped_column(JSON, default=list)
    raw: Mapped[dict[str, Any]] = mapped_column(JSON)
    latency_ms: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AnswerAnalysis(Base):
    __tablename__ = "answer_analyses"

    answer_id: Mapped[str] = mapped_column(ForeignKey("answers.id"), primary_key=True)
    mentioned: Mapped[bool]
    rank: Mapped[int | None]
    competitors: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    sentiment: Mapped[str | None] = mapped_column(String(16))
    own_site_cited: Mapped[bool]
    accuracy: Mapped[dict[str, Any]] = mapped_column(JSON)
    rule_conflict: Mapped[bool] = mapped_column(default=False)
    data: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))


class Report(Base):
    __tablename__ = "reports"

    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id"), primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Plan(Base):
    __tablename__ = "plans"

    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id"), primary_key=True)
    data: Mapped[dict[str, Any]] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Booking(Base):
    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=partial(_identifier, "bk"))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    run_id: Mapped[str] = mapped_column(ForeignKey("runs.id"))
    package: Mapped[str] = mapped_column(String(16))
    contact_name: Mapped[str] = mapped_column(Text)
    contact: Mapped[str] = mapped_column(String(120))
    gap_titles: Mapped[list[str]] = mapped_column(JSON, default=list)
    note: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(16), default="received")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
