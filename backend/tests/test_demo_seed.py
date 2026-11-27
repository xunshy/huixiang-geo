import json
import os
import subprocess
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, select
from sqlalchemy.orm import sessionmaker

from app.api.dependencies import get_sessions
from app.db import make_engine
from app.main import app
from app.models import Answer, Plan

BACKEND = Path(__file__).resolve().parents[1]


def _python(env, *args):
    return subprocess.run(
        [sys.executable, "-B", *args], cwd=BACKEND, env=env, capture_output=True,
        encoding="utf-8", timeout=60,
    )


def test_seed_cli_through_real_routes_persists_complete_demo(tmp_path, monkeypatch):
    database = URL.create("sqlite", database=str(tmp_path / "demo.db"))
    env = {
        **os.environ, "DATABASE_URL": str(database), "GEO_MOCK_FIXTURE": "unused-demo-file.json",
        "PYTHONIOENCODING": "utf-8",
    }
    env.pop("GEO_LIVE", None)
    migrated = _python(env, "-m", "alembic", "upgrade", "head")
    assert migrated.returncode == 0, migrated.stderr

    seeded = _python(env, "-m", "scripts.seed_demo")
    assert seeded.returncode == 0, seeded.stderr
    output = json.loads(seeded.stdout)
    project_id, run_id = output["project_id"], output["run_id"]
    assert output["test_data"] and output["answers"] == 15
    assert output["urls"]["questions"] == f"http://localhost:8000/api/projects/{project_id}/questions"
    assert output["urls"]["report"] == f"http://localhost:8000/api/runs/{run_id}/report"

    engine = make_engine(database)
    try:
        sessions = sessionmaker(bind=engine)
        with sessions() as db:
            saved = db.get(Plan, run_id)
            assert saved is not None
            assert saved.data["project_id"] == project_id
            assert saved.data["is_sample"] is True
            assert saved.data["summary_basis"]["answers"] == 15
            assert saved.data["gaps"] and saved.data["onsite"] and saved.data["offsite"]
            correction, = saved.data["corrections"]
            assert correction["fact"] == "废水比"
            assert correction["correct"] == "2:1"
            assert correction["wrong_in"] == ["deepseek"]
            assert "3:1" in correction["reason"]
            answers = db.scalars(select(Answer).where(Answer.run_id == run_id)).all()
            assert len(answers) == 15 and len({answer.text for answer in answers}) == 15
            assert all(answer.raw["mock"] and answer.raw["fixture"].startswith("demo_") for answer in answers)

        monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)
        with TestClient(app) as client:
            response = client.get(f"/api/runs/{run_id}/report")
            assert response.status_code == 200, response.text
            report = response.json()
            assert report["meta"]["collected_via"] == "MockProvider"
            assert report["meta"]["citation_unsupported_platforms"] == ["deepseek"]
            assert report["metrics"]["mention_rate"] == 7 / 15
            assert report["metrics"]["citation_rate"] == 4 / 10
            assert report["metrics"]["accuracy_rate"] == 2 / 3
            assert len(report["citation_sources"]) == 3
            assert client.post(f"/api/runs/{run_id}/plan").json() == saved.data
    finally:
        engine.dispose()


def test_seed_refuses_live_mode_before_writing_a_database(tmp_path):
    path = tmp_path / "do-not-create.db"
    env = {**os.environ, "GEO_LIVE": "1", "DATABASE_URL": str(URL.create("sqlite", database=str(path)))}

    seeded = _python(env, "-m", "scripts.seed_demo")

    assert seeded.returncode == 1
    assert "GEO_LIVE" in seeded.stderr
    assert not path.exists()


@pytest.mark.parametrize(
    "origin,allowed",
    [
        ("http://localhost:3000", True),
        ("http://localhost:3050", True),
        ("http://localhost:3100", True),
        ("http://localhost:2999", False),
        ("http://localhost:3101", False),
        ("http://localhost.evil.example:3000", False),
    ],
)
def test_dev_cors_preflight_only_allows_localhost_port_range(origin, allowed):
    with TestClient(app) as client:
        response = client.options("/api/projects", headers={
            "Origin": origin, "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type",
        })
    assert response.status_code == (200 if allowed else 400)
    assert response.headers.get("Access-Control-Allow-Origin") == (origin if allowed else None)
