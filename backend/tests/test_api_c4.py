import asyncio
from threading import Event
from time import monotonic, sleep

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, func, select
from sqlalchemy.orm import sessionmaker

from app.api import projects
from app.api.dependencies import get_llm_factory, get_provider_factory, get_sessions
from app.db import Base, make_engine
from app.main import app
from app.models import Answer, AnswerAnalysis, Run
from app.pipeline.answer_analysis import mock_analysis
from app.pipeline.crawl import CrawledPage
from app.pipeline.llm import MockLLM
from app.providers import MockProvider, ProviderAnswer, ProviderConfigurationError

_SITE = "https://example.com/"


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.delenv("GEO_LIVE", raising=False)
    monkeypatch.delenv("GEO_MOCK_FIXTURE", raising=False)
    engine = make_engine(URL.create("sqlite", database=str(tmp_path / "geo.db")))
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)
    with TestClient(app) as client:
        yield client, sessions
    engine.dispose()


def _project(client, competitors=None):
    response = client.post("/api/projects", json={
        "site_url": _SITE, "industry": "饮水设备", "products": ["净水器"],
        "aliases": ["清泉", "Clear Spring"], "competitors": ["碧水"] if competitors is None else competitors,
    })
    assert response.status_code == 201, response.text
    assert response.json()["profile"] is None
    assert response.json()["locale"] == "zh-CN"
    return f"/api/projects/{response.json()['id']}"


def _wait(client, url):
    deadline = monotonic() + 15
    while monotonic() < deadline:
        status = client.get(url).json()
        if status["status"] in {"done", "failed"}:
            return status
        sleep(0.02)
    pytest.fail(f"Run has not finished: {status}")


def test_project_to_answer_api_persists_all_216_mock_answers(api, monkeypatch):
    client, sessions = api
    project = _project(client)
    gate = Event()
    llm = MockLLM(fallback=mock_analysis)

    class PausedMockProvider(MockProvider):
        async def ask(self, question):
            assert await asyncio.to_thread(gate.wait, 5)
            return await super().ask(question)

    async def crawl(url):
        assert url == _SITE
        return [CrawledPage(url, "清泉", "净水器保修两年")]

    monkeypatch.setattr(projects, "crawl_site", crawl)
    monkeypatch.setitem(app.dependency_overrides, get_provider_factory, lambda: PausedMockProvider)
    generated_profile = client.post(f"{project}/profile")
    assert generated_profile.status_code == 200, generated_profile.text
    edited = client.put(f"{project}/profile", json={"facts": {"保修期": "两年"}})
    assert edited.json()["facts"] == {"保修期": "两年"}
    generation = client.post(f"{project}/questions:generate", json={"per_stage": 5, "branded_ratio": 0.16})
    assert generation.status_code == 200, generation.text
    questions = generation.json()["questions"]
    assert len(questions) == 24
    assert len({item["id"] for item in questions}) == 24
    assert client.get(f"{project}/questions").json() == generation.json()

    monkeypatch.setitem(app.dependency_overrides, get_llm_factory, lambda: lambda _fallback: llm)
    response = client.post(f"{project}/runs", json={
        "platforms": ["chatgpt", "deepseek", "perplexity"], "samples": 3,
    })
    assert response.status_code == 202, response.text
    assert response.json()["status"] == "queued"
    assert response.json()["estimated_calls"] == 216
    run_url = f"/api/runs/{response.json()['id']}"
    assert client.get(run_url).json()["status"] in {"queued", "running"}

    replacement = client.put(f"{project}/questions", json={"questions": [questions[0]]})
    assert replacement.status_code == 200, replacement.text
    assert replacement.json()["questions"][0]["id"] != questions[0]["id"]
    gate.set()

    assert _wait(client, run_url) == {
        "status": "done", "progress": {"done": 216, "total": 216}, "errors": [],
    }
    items = client.get(f"{run_url}/answers").json()["items"]
    assert len(items) == len(llm.calls) == 216
    assert {item["question_id"] for item in items} == {item["id"] for item in questions}
    question_fields = {
        item["id"]: {field: item[field] for field in ("text", "stage", "branded")} for item in questions
    }
    assert all(item["question"] == question_fields[item["question_id"]] for item in items)
    assert {item["sample"] for item in items} == {1, 2, 3}
    assert all(item["text"].startswith("[MockProvider]") and item["mock"] for item in items)
    filtered = client.get(
        f"{run_url}/answers", params={"platform": "deepseek", "stage": "discover", "mentioned": "false"},
    )
    assert len(filtered.json()["items"]) == 15
    report = client.get(f"{run_url}/report")
    assert report.status_code == 200, report.text
    assert report.json()["meta"] == {
        "questions": 24, "platforms": 3, "samples": 3, "answers": 216,
        "collected_via": "MockProvider", "citation_unsupported_platforms": ["deepseek"],
        "platforms_list": ["chatgpt", "deepseek", "perplexity"],
        "project": {
            "id": project.rsplit("/", 1)[-1], "brand": "清泉", "site_url": _SITE, "industry": "饮水设备",
        },
    }
    with sessions() as db:
        assert db.scalar(select(func.count()).select_from(Answer)) == 216
        assert db.scalar(select(func.count()).select_from(AnswerAnalysis)) == 216
        assert db.scalars(select(Answer.raw)).first()["mock"] is True
        assert db.scalars(select(AnswerAnalysis.data)).first() == mock_analysis()


def test_run_isolates_platform_errors_and_keeps_raw_answer_after_analysis_error(api, monkeypatch):
    client, sessions = api
    project = _project(client)
    client.put(f"{project}/questions", json={"questions": [{"text": "怎么选？", "stage": "compare"}]})

    class Unavailable(MockProvider):
        async def ask(self, question):
            raise ProviderConfigurationError("deepseek: test unavailable")

    class CitingMock(MockProvider):
        async def ask(self, question):
            return ProviderAnswer(
                text="清泉是一种选择", citations=[{"url": _SITE, "domain": "example.com"}],
                raw={"mock": True, "nested": {"original": True}}, latency_ms=1,
            )

    providers = {"deepseek": Unavailable("deepseek"), "chatgpt": CitingMock("chatgpt")}
    monkeypatch.setitem(app.dependency_overrides, get_provider_factory, lambda: providers.__getitem__)
    invalid = {"rank": "first"}
    llm = MockLLM([invalid])
    monkeypatch.setitem(app.dependency_overrides, get_llm_factory, lambda: lambda _fallback: llm)
    response = client.post(f"{project}/runs", json={"platforms": list(providers), "samples": 1})
    assert response.status_code == 202, response.text
    run_id = response.json()["id"]
    url = f"/api/runs/{run_id}"

    status = _wait(client, url)
    assert status["status"] == "done"
    assert status["progress"] == {"done": 2, "total": 2}
    item, = client.get(f"{url}/answers", params={"mentioned": True}).json()["items"]
    assert item["analysis"]["mentioned"] is True
    assert item["analysis"]["own_site_cited"] is True
    assert item["analysis"]["sentiment"] is None
    with sessions() as db:
        assert {error["code"] for error in db.get(Run, run_id).errors} == {
            "provider_unavailable", "analysis_failed",
        }
        assert db.get(Answer, item["id"]).raw["nested"] == {"original": True}
        assert db.get(AnswerAnalysis, item["id"]).data == invalid


def test_api_reports_input_and_missing_resource_errors(api):
    client, _ = api
    response = client.get("/api/runs/missing")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "run_not_found"
    project = _project(client)
    response = client.post(f"{project}/runs", json={"platforms": ["chatgpt"]})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "questions_required"
    response = client.post(f"{project}/runs", json={"platforms": ["no-such-platform"]})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_request"


def test_report_recounts_competitors_from_raw_answers_and_detection_limits_concurrency(api, monkeypatch):
    client, sessions = api
    project = _project(client, competitors=[{"name": "碧水", "aliases": ["Bishui"]}, "沁源"])
    questions = client.put(f"{project}/questions", json={
        "questions": [{"text": "怎么选？", "stage": "compare"}],
    })
    assert questions.status_code == 200
    gate = Event()

    class MeasuredProvider(MockProvider):
        def __init__(self, platform, limit):
            super().__init__(platform)
            self.max_concurrency = limit
            self.active = 0
            self.peak = 0
            self.reached_limit = Event()

        async def ask(self, question):
            self.active += 1
            self.peak = max(self.peak, self.active)
            if self.active == self.max_concurrency:
                self.reached_limit.set()
            try:
                assert await asyncio.to_thread(gate.wait, 5)
                return ProviderAnswer("清泉和 Bishui 是两个选项。", [], {"mock": True}, 0)
            finally:
                self.active -= 1

    providers = {"chatgpt": MeasuredProvider("chatgpt", 2), "deepseek": MeasuredProvider("deepseek", 1)}
    monkeypatch.setitem(app.dependency_overrides, get_provider_factory, lambda: providers.__getitem__)
    response = client.post(f"{project}/runs", json={"platforms": list(providers), "samples": 3})
    assert response.status_code == 202, response.text
    run_id = response.json()["id"]
    run_url = f"/api/runs/{run_id}"
    try:
        assert all(provider.reached_limit.wait(2) for provider in providers.values())
        assert client.get(f"{run_url}/report").status_code == 409
    finally:
        gate.set()
    assert _wait(client, run_url)["progress"] == {"done": 6, "total": 6}
    assert {name: provider.peak for name, provider in providers.items()} == {"chatgpt": 2, "deepseek": 1}
    with sessions.begin() as db:
        # Historical C4 analysis could contain an LLM-only competitor.
        for row in db.scalars(select(AnswerAnalysis)):
            assert row.competitors == [{"name": "碧水", "rank": None, "sentiment": None}]
            row.competitors = [{"name": "沁源", "rank": 1}]
    report = client.get(f"{run_url}/report")
    assert report.status_code == 200, report.text
    assert report.json()["metrics"]["sov"] == 0.5
    assert report.json()["competitors_sov"] == {"碧水": 0.5, "沁源": 0.0}
    assert report.json()["meta"]["project"]["brand"] == "清泉"  # No generated profile yet.
