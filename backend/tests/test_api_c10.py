from datetime import UTC, datetime
from io import BytesIO
from urllib.parse import unquote

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader
from sqlalchemy import URL, select
from sqlalchemy.orm import sessionmaker

from app.api import runs
from app.api.dependencies import get_sessions
from app.db import Base, make_engine
from app.main import app
from app.models import Answer, Project, Question, QuestionSet, Run


@pytest.fixture
def project_api(tmp_path, monkeypatch):
    engine = make_engine(URL.create("sqlite", database=str(tmp_path / "geo.db")))
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)
    try:
        with TestClient(app) as client:
            response = client.post("/api/projects", json={
                "site_url": "https://qingquan.example",
                "industry": "净水",
                "products": ["净水器"],
                "aliases": ["备用品牌"],
            })
            assert response.status_code == 201
            yield client, sessions, response.json()["id"]
    finally:
        engine.dispose()


def _seed_run(sessions, project_id, *, status="done"):
    with sessions.begin() as db:
        project = db.get(Project, project_id)
        project.profile = {"brand": "清泉净水"}
        question_set = QuestionSet(project_id=project_id)
        db.add(question_set)
        db.flush()
        question = Question(
            question_set_id=question_set.id, text="原始问题？", stage="discover",
            persona="", branded=False,
        )
        run = Run(
            question_set_id=question_set.id, platforms=["chatgpt"], samples=1, status=status,
            created_at=datetime(2026, 9, 17, 20, tzinfo=UTC),
        )
        db.add_all([question, run])
        db.flush()
        db.add(Answer(
            run_id=run.id, question_id=question.id, platform="chatgpt", sample=1,
            text="推荐清泉净水。", raw={"mock": True},
        ))
        return run.id, question_set.id, question.id


@pytest.mark.parametrize(
    ("locale", "title"), [("zh-CN", "品牌 AI 可见度报告"), ("en", "Brand AI visibility report")],
)
def test_report_pdf_uses_json_report_data_and_brand_filename(project_api, monkeypatch, locale, title):
    client, sessions, project_id = project_api
    run_id, _, _ = _seed_run(sessions, project_id)
    report_url = f"/api/runs/{run_id}/report"
    json_report = client.get(report_url).json()
    renderer = runs.render_report_pdf

    def verify_renderer(report, project, language):
        assert report == json_report
        assert project["profile"]["brand"] == "清泉净水"
        assert language == locale
        return renderer(report, project, language)

    monkeypatch.setattr(runs, "render_report_pdf", verify_renderer)
    response = client.get(f"{report_url}.pdf", params={"locale": locale})

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert unquote(disposition.split("filename*=UTF-8''")[1]) == "清泉净水-2026-09-17.pdf"
    reader = PdfReader(BytesIO(response.content), strict=True)
    assert "清泉净水" in reader.pages[0].extract_text()
    assert title in reader.pages[0].extract_text()


def test_report_pdf_404_422_and_pending_status(project_api):
    client, sessions, project_id = project_api
    run_id, _, _ = _seed_run(sessions, project_id, status="running")
    missing = client.get("/api/runs/missing/report.pdf")
    invalid = client.get(f"/api/runs/{run_id}/report.pdf", params={"locale": "ja"})
    pending = client.get(f"/api/runs/{run_id}/report.pdf")

    assert (missing.status_code, missing.json()["error"]["code"]) == (404, "run_not_found")
    assert (invalid.status_code, invalid.json()["error"]["code"]) == (422, "invalid_request")
    assert (pending.status_code, pending.json()["error"]["code"]) == (409, "report_not_ready")


def test_put_profile_persists_manual_fields_and_preserves_existing_metadata(project_api):
    client, sessions, project_id = project_api
    with sessions.begin() as db:
        project = db.get(Project, project_id)
        project.profile = {
            "brand": "清泉净水", "selling_points": ["旧" * 26],
            "facts": [{"key": "保修", "value": "两年", "source_url": "https://qingquan.example"}],
        }
    update = {"business": "家用净水", "facts": {"保修": "两年", "安装": "免打孔"}}
    response = client.put(f"/api/projects/{project_id}/profile", json=update)

    assert response.status_code == 200
    assert response.json()["business"] == update["business"]
    assert response.json()["facts"] == update["facts"]
    with sessions() as db:
        profile = db.get(Project, project_id).profile
        assert profile["brand"] == "清泉净水"
        assert profile["selling_points"] == ["旧" * 26]
        assert profile["facts"] == [
            {"key": "保修", "value": "两年", "source_url": "https://qingquan.example"},
            {"key": "安装", "value": "免打孔", "source_url": "manual"},
        ]


def test_put_profile_returns_404_and_rejects_invalid_brand_profile(project_api):
    client, sessions, project_id = project_api
    missing = client.put("/api/projects/missing/profile", json={"business": "家用净水"})
    invalid = client.put(
        f"/api/projects/{project_id}/profile", json={"selling_points": ["长" * 26]},
    )

    assert (missing.status_code, missing.json()["error"]["code"]) == (404, "project_not_found")
    assert (invalid.status_code, invalid.json()["error"]["code"]) == (422, "invalid_profile")
    assert "selling_points" in invalid.json()["error"]["message"]
    with sessions() as db:
        assert db.get(Project, project_id).profile is None


def test_put_questions_deduplicates_and_preserves_existing_run_version(project_api):
    client, sessions, project_id = project_api
    run_id, old_set_id, old_question_id = _seed_run(sessions, project_id)
    url = f"/api/projects/{project_id}/questions"
    first = {"text": "ＡＩ问答？", "stage": "compare", "persona": "首条", "branded": False}
    last = {"text": "清泉值得买吗？", "stage": "brand_check", "persona": "读者", "branded": True}
    response = client.put(url, json={"questions": [
        first, {**first, "text": "ai 问答!", "persona": "重复项"}, last,
    ]})

    assert response.status_code == 200
    questions = response.json()["questions"]
    assert [{key: value for key, value in row.items() if key != "id"} for row in questions] == [
        first, last,
    ]
    assert client.get(url).json() == response.json()
    with sessions() as db:
        assert db.get(Run, run_id).question_set_id == old_set_id
        assert db.get(Question, old_question_id).text == "原始问题？"
        current = db.get(Question, questions[0]["id"])
        assert current.question_set_id != old_set_id
        assert db.scalar(select(Answer.question_id).where(Answer.run_id == run_id)) == old_question_id


@pytest.mark.parametrize("invalid", [{"stage": "unknown"}, {"branded": "true"}, {"branded": 0}])
def test_put_questions_handles_404_and_422_without_creating_version(project_api, invalid):
    client, sessions, project_id = project_api
    question = {"text": "怎么选？", "stage": "discover", "branded": False}
    missing = client.put("/api/projects/missing/questions", json={"questions": [question]})
    rejected = client.put(
        f"/api/projects/{project_id}/questions", json={"questions": [{**question, **invalid}]},
    )

    assert (missing.status_code, missing.json()["error"]["code"]) == (404, "project_not_found")
    assert (rejected.status_code, rejected.json()["error"]["code"]) == (422, "invalid_request")
    with sessions() as db:
        assert db.scalar(select(QuestionSet.id).where(QuestionSet.project_id == project_id)) is None
