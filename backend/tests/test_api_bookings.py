import logging
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import URL, select, text
from sqlalchemy.orm import sessionmaker

from app.api.dependencies import get_sessions
from app.db import Base, make_engine
from app.main import app
from app.models import Booking, Project, QuestionSet, Run

_CONTACT = "booking-contact@example.com"
_NAME = "预约测试联系人"


@pytest.fixture
def booking_api(tmp_path, monkeypatch):
    engine = make_engine(URL.create("sqlite", database=str(tmp_path / "geo.db")))
    Base.metadata.create_all(engine)
    sessions = sessionmaker(bind=engine)
    with sessions.begin() as db:
        project, other_project = [
            Project(site_url=f"https://{host}.example", industry="净水", products=["净水器"])
            for host in ("one", "two")
        ]
        db.add_all([project, other_project])
        db.flush()
        question_set = QuestionSet(project_id=project.id)
        db.add(question_set)
        db.flush()
        run = Run(question_set_id=question_set.id, platforms=["chatgpt"], samples=1)
        db.add(run)
        db.flush()
        payload = {
            "project_id": project.id,
            "run_id": run.id,
            "package": "quarterly",
            "contact_name": _NAME,
            "contact": _CONTACT,
        }
        other_project_id = other_project.id

    monkeypatch.setitem(app.dependency_overrides, get_sessions, lambda: sessions)
    try:
        with TestClient(app) as client:
            yield client, sessions, payload, other_project_id
    finally:
        engine.dispose()


def test_post_bookings_persists_fields_and_only_returns_receipt(booking_api, caplog):
    client, sessions, payload, _ = booking_api
    payload.update(gap_titles=["租房净水"], note="希望下周沟通")

    with caplog.at_level(logging.INFO, logger="sqlalchemy.engine"):
        response = client.post("/api/bookings", json=payload)

    assert response.status_code == 201
    receipt = response.json()
    assert set(receipt) == {"id", "status", "created_at"}
    assert receipt["id"].startswith("bk_")
    assert receipt["status"] == "received"
    assert datetime.fromisoformat(receipt["created_at"]).tzinfo == UTC
    assert _CONTACT not in caplog.text and _NAME not in caplog.text
    assert "parameters hidden" in caplog.text
    with sessions() as db:
        stored = db.get(Booking, receipt["id"])
        assert stored is not None
        assert all(getattr(stored, field) == value for field, value in payload.items())
        assert stored.status == "received"


def test_post_bookings_accepts_a_120_character_contact(booking_api):
    client, sessions, payload, _ = booking_api
    payload["contact"] = "x" * 120

    response = client.post("/api/bookings", json=payload)

    assert response.status_code == 201
    with sessions() as db:
        stored = db.get(Booking, response.json()["id"])
        assert stored.contact == payload["contact"]
        assert stored.gap_titles == []
        assert stored.note is None


def test_post_bookings_accepts_maximum_booking_lengths(booking_api):
    client, sessions, payload, _ = booking_api
    payload.update(contact_name="陈" * 60, note="注" * 1000, gap_titles=["题" * 120] * 10)

    response = client.post("/api/bookings", json=payload)

    assert response.status_code == 201
    with sessions() as db:
        stored = db.get(Booking, response.json()["id"])
        assert stored.contact_name == payload["contact_name"]
        assert stored.note == payload["note"]
        assert stored.gap_titles == payload["gap_titles"]


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("contact_name", None),
        ("contact", None),
        ("contact_name", "   "),
        ("contact_name", "陈" * 61),
        ("contact", "   "),
        ("contact", "x" * 121),
        ("contact", " " + "x" * 120),
        ("note", "注" * 1001),
        ("gap_titles", ["题"] * 11),
        ("gap_titles", ["题" * 121]),
        ("package", "other"),
    ],
)
def test_post_bookings_rejects_invalid_input_without_persisting(booking_api, field, value):
    client, sessions, payload, _ = booking_api
    if value is None:
        payload.pop(field)
    else:
        payload[field] = value

    response = client.post("/api/bookings", json=payload)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "invalid_request"
    assert field in response.json()["error"]["message"]
    assert _CONTACT not in response.text and _NAME not in response.text
    with sessions() as db:
        assert db.scalar(select(Booking.id)) is None


@pytest.mark.parametrize("invalid_contact", [_CONTACT.ljust(121, "x"), {"value": _CONTACT}])
def test_post_bookings_422_omits_invalid_contact_input(booking_api, invalid_contact):
    client, _, payload, _ = booking_api
    payload["contact"] = invalid_contact

    response = client.post("/api/bookings", json=payload)

    assert response.status_code == 422
    result = response.json()
    assert set(result) == {"error"}
    assert set(result["error"]) == {"code", "message"}
    assert result["error"]["code"] == "invalid_request"
    assert "body.contact" in result["error"]["message"]
    assert _CONTACT not in response.text


def test_post_bookings_rejects_a_run_from_another_project(booking_api):
    client, sessions, payload, other_project_id = booking_api
    payload["project_id"] = other_project_id

    response = client.post("/api/bookings", json=payload)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "run_project_mismatch"
    with sessions() as db:
        assert db.scalar(select(Booking.id)) is None


def test_post_bookings_does_not_expose_contact_on_insert_failure(booking_api, caplog):
    client, sessions, payload, _ = booking_api
    with sessions.begin() as db:
        db.execute(text(
            "CREATE TRIGGER fail_booking BEFORE INSERT ON bookings "
            "BEGIN SELECT RAISE(ABORT, 'test insert failure'); END"
        ))

    with caplog.at_level(logging.INFO, logger="sqlalchemy.engine"):
        response = client.post("/api/bookings", json=payload)

    assert response.status_code == 500
    assert response.json()["error"]["code"] == "booking_save_failed"
    assert _CONTACT not in response.text and _NAME not in response.text
    assert _CONTACT not in caplog.text and _NAME not in caplog.text
    with sessions() as db:
        assert db.scalar(select(Booking.id)) is None
