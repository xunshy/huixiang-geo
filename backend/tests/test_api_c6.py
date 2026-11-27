import asyncio

import respx
from fastapi.testclient import TestClient
from sqlalchemy import URL, select
from sqlalchemy.orm import sessionmaker

from app.api.dependencies import get_sessions
from app.db import Base, make_engine
from app.main import app
from app.models import Answer, AnswerAnalysis, Plan, Question, QuestionSet, Run


def _completed_run(sessions, project_id, platform, mentioned, citations):
    with sessions.begin() as db:
        question_set = db.scalar(select(QuestionSet).where(QuestionSet.project_id == project_id))
        question = db.scalar(select(Question).where(Question.question_set_id == question_set.id))
        run = Run(
            question_set_id=question_set.id, platforms=[platform], samples=1,
            status="done", progress_done=1, progress_total=1,
        )
        db.add(run)
        db.flush()
        answer = Answer(
            run_id=run.id, question_id=question.id, platform=platform, sample=1,
            text="我推荐清泉和沁源。" if mentioned else "我推荐沁源。",
            citations=citations, raw={"mock": True},
        )
        db.add(answer)
        db.flush()
        db.add(AnswerAnalysis(
            answer_id=answer.id, mentioned=mentioned, rank=1 if mentioned else None,
            own_site_cited=False, accuracy={"checked": False, "ok": None, "issues": []},
        ))
        return run.id, question.id


@respx.mock
def test_c6_plan_and_retest_routes_use_persisted_and_grounded_data(tmp_path, monkeypatch):
    monkeypatch.delenv("GEO_LIVE", raising=False)
    engine = make_engine(URL.create("sqlite", database=str(tmp_path / "c6.db")))
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)

    async def resolve(*args, **kwargs):
        return [(None, None, None, None, ("93.184.216.34", 443))]

    monkeypatch.setattr(asyncio.BaseEventLoop, "getaddrinfo", resolve)
    robots = respx.get("https://93.184.216.34/robots.txt").respond(
        text="User-agent: GPTBot\nDisallow: /",
    )
    respx.get("https://93.184.216.34/").respond(html="<title>官网</title><h1>清泉</h1>")
    respx.get("https://93.184.216.34/llms.txt").respond(404)

    with TestClient(app) as client:
        request = {
            "site_url": "https://example.com", "industry": "家用净水器", "products": ["净水器"],
            "aliases": ["清泉"], "competitors": ["沁源"],
        }
        project = client.post("/api/projects", json=request).json()["id"]
        foreign = client.post("/api/projects", json=request).json()["id"]
        assert client.put(f"/api/projects/{project}/questions", json={
            "questions": [{"text": "净水器该选哪家？", "stage": "choose_brand"}],
        }).status_code == 200
        before, question_id = _completed_run(
            sessions, project, "chatgpt", False, [{"url": "https://zhihu.com/p/123", "domain": "zhihu.com"}],
        )
        after, _ = _completed_run(sessions, project, "deepseek", True, [])
        plan_url = f"/api/runs/{before}/plan"
        response = client.post(plan_url)
        assert response.status_code == 200, response.text
        plan = response.json()
        assert plan["gaps"][0]["priority"] == 1
        assert plan["gaps"][0]["question_ids"] == [question_id]
        assert "ChatGPT 提及沁源" in plan["onsite"][0]["reason"]
        assert question_id not in plan["onsite"][0]["reason"]
        assert plan["offsite"][0]["channel"] == "zhihu.com"
        assert plan["is_sample"] is True
        assert plan["question_refs"][question_id]["competitors_mentioned"] == ["沁源"]
        assert client.post(plan_url).json() == plan
        assert robots.call_count == 1
        assert robots.calls.last.request.headers["Host"] == "example.com"

        params = {"before": before, "after": after}
        comparison = client.get(f"/api/projects/{project}/compare", params=params)
        assert comparison.status_code == 200, comparison.text
        data = comparison.json()
        assert data["before"]["mention_rate"] == 0
        assert data["after"]["mention_rate"] == 1
        assert data["after"]["citation_rate"] is None
        assert data["targets"] == plan["targets"]
        assert data["completed_actions_summary"] == []
        assert data["by_platform"][0]["after_mention_rate"] is None
        assert data["by_platform"][1]["after_citation_rate"] is None
        assert client.get(f"/api/projects/{foreign}/compare", params=params).status_code == 404
    with sessions() as db:
        assert db.get(Plan, before).data == plan
    engine.dispose()
