from collections.abc import Callable, Iterator
from typing import Annotated

from fastapi import Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import Project, Run
from app.pipeline.llm import LLM, MockResponse, build_llm
from app.pipeline.run_detection import ProviderFactory, SessionFactory
from app.providers import get_provider

LLMFactory = Callable[[MockResponse], LLM]


def get_sessions() -> SessionFactory:
    return SessionLocal


def get_db(sessions: Annotated[SessionFactory, Depends(get_sessions)]) -> Iterator[Session]:
    with sessions() as db:
        yield db


def get_llm_factory() -> LLMFactory:
    return build_llm


def get_provider_factory() -> ProviderFactory:
    return get_provider


Database = Annotated[Session, Depends(get_db)]
LLMs = Annotated[LLMFactory, Depends(get_llm_factory)]


def api_error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status, detail={"code": code, "message": message})


def require_project(db: Session, project_id: str) -> Project:
    project = db.get(Project, project_id)
    if project is None:
        raise api_error(404, "project_not_found", "项目不存在")
    return project


def require_run(db: Session, run_id: str) -> Run:
    run = db.get(Run, run_id)
    if run is None:
        raise api_error(404, "run_not_found", "检测不存在")
    return run
