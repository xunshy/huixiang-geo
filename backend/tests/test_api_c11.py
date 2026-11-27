from copy import deepcopy

from fastapi.testclient import TestClient
from sqlalchemy import URL, select
from sqlalchemy.orm import sessionmaker

from app.api import plans
from app.api.dependencies import get_sessions
from app.db import Base, make_engine
from app.main import app
from app.models import Answer, AnswerAnalysis, Plan, Project, QuestionSet, Run
from app.pipeline.site_audit import SiteAudit


def test_plan_fields_are_derived_from_run_snapshot_including_legacy_plans(tmp_path, monkeypatch):
    monkeypatch.delenv("GEO_LIVE", raising=False)
    engine = make_engine(URL.create("sqlite", database=str(tmp_path / "c11.db")))
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)
    site_url = "https://example.com/"

    async def audit(url, citations):
        return SiteAudit("missing", {}, "missing", f"{site_url}llms.txt", [], [])

    monkeypatch.setattr(plans, "audit_site", audit)
    try:
        with TestClient(app) as client:
            request = {
                "site_url": site_url, "industry": "家用净水器", "products": ["净水器"],
                "aliases": ["清泉", "第二别名"],
            }
            project_id = client.post("/api/projects", json=request).json()["id"]
            project_url = f"/api/projects/{project_id}"
            original = [
                {"text": "清泉净水器的废水比是多少？", "stage": "brand_check", "branded": True},
                {"text": "租房装净水器要不要打孔？", "stage": "discover"},
            ]
            questions = client.put(f"{project_url}/questions", json={"questions": original}).json()["questions"]
            with sessions.begin() as db:
                project = db.get(Project, project_id)
                project.profile = {"brand": "清泉净水", "facts": {"废水比": "2:1"}}
                question_set = db.scalar(select(QuestionSet).where(QuestionSet.project_id == project_id))
                run = Run(
                    question_set_id=question_set.id, platforms=["deepseek", "chatgpt", "perplexity"],
                    samples=2, status="done",
                )
                db.add(run)
                db.flush()
                run_id = run.id
                for platform, sample, stated in [("deepseek", 1, "4:1"), ("deepseek", 2, "4:1"), ("chatgpt", 1, "3:1")]:
                    answer = Answer(
                        run_id=run_id, question_id=questions[0]["id"], platform=platform, sample=sample,
                        text=f"清泉净水器的废水比是 {stated}。", raw={"mock": True},
                    )
                    db.add(answer)
                    db.flush()
                    db.add(AnswerAnalysis(
                        answer_id=answer.id, mentioned=True, own_site_cited=False,
                        accuracy={"checked": True, "ok": False, "issues": [
                            {"fact": "废水比", "expected": "2:1", "stated": stated},
                        ]},
                    ))

            replacement = client.put(f"{project_url}/questions", json={
                "questions": [{"text": "新问题集的问题？", "stage": "solution"}],
            })
            assert replacement.status_code == 200
            run_url = f"/api/runs/{run_id}"
            report = client.get(f"{run_url}/report")
            assert report.status_code == 200
            meta = report.json()["meta"]
            assert meta["platforms_list"] == ["deepseek", "chatgpt", "perplexity"]
            assert meta["project"] == {
                "id": project_id, "brand": "清泉净水", "site_url": site_url, "industry": "家用净水器",
            }

            plan_url = f"{run_url}/plan"
            response = client.post(plan_url)
            assert response.status_code == 200, response.text
            plan = response.json()
            correction, = plan["corrections"]
            assert correction["stated"] == ["3:1", "4:1"]
            assert plan["questions"] == {
                question["id"]: {"text": question["text"], "stage": question["stage"]} for question in questions
            }
            with sessions.begin() as db:
                saved = db.get(Plan, run_id)
                assert saved.data == plan
                legacy = deepcopy(plan)
                del legacy["questions"]
                del legacy["corrections"][0]["stated"]
                qid = questions[0]["id"]
                legacy["corrections"][0]["reason"] = (
                    f"用官网说明纠正已核实的错误。依据：废水比 的核实值为 2:1，"
                    f"chatgpt 在 {qid} 回答为 3:1、deepseek 在 {qid} 回答为 4:1。"
                )
                saved.data = legacy
                db.get(Project, project_id).profile = {"brand": "清泉净水", "facts": {"废水比": "1:1"}}

            async def unexpected_audit(*args):
                raise AssertionError("cached plans must not trigger an audit")

            monkeypatch.setattr(plans, "audit_site", unexpected_audit)
            cached = client.post(plan_url)
            assert cached.status_code == 200, cached.text
            assert cached.json() == plan
            assert qid not in cached.json()["corrections"][0]["reason"]
    finally:
        engine.dispose()
