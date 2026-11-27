import asyncio
from pathlib import Path

import httpx
import pytest
import respx
from alembic import command
from alembic.config import Config
from sqlalchemy import URL, inspect

import app.db
from app.pipeline.answer_analysis import AnalysisContext, analyze_answer, mock_analysis
from app.pipeline.llm import MockLLM, ProviderLLM, build_llm
from app.providers import ProviderAnswer


def test_analysis_applies_rules_and_preserves_llm_output():
    original = {
        **mock_analysis(), "mentioned": True, "rank": 2, "sentiment": "negative",
        "summary": "原模型摘要", "extra_evidence": "保留新增字段",
    }
    mock = MockLLM([original])
    answer = ProviderAnswer(
        "普通滤芯，参见 https://qingquan.example/清泉",
        [{"url": "https://docs.qingquan.example/faq", "domain": "docs.qingquan.example"}],
        {}, 0,
    )
    context = AnalysisContext("清泉", ["QingQuan"], ["碧水"], "www.qingquan.example", {"保修期": "两年"})

    result, error = asyncio.run(analyze_answer(mock, "滤芯怎么样？", "deepseek", answer, context))

    assert error is None
    assert result["mentioned"] is False
    assert result["own_site_cited"] is True
    assert result["rule_conflict"] is True
    assert result["rank"] is result["sentiment"] is None
    assert result["data"] == original
    assert '"保修期": "两年"' in mock.calls[0][0]


def test_analysis_keeps_valid_rank_sentiment_and_accuracy():
    original = {
        **mock_analysis(), "mentioned": True, "rank": 1, "sentiment": "positive",
        "accuracy": {"checked": True, "ok": False, "issues": [
            {"fact": "保修期", "expected": "两年", "stated": "三年", "evidence": "保修三年"},
        ]},
    }
    answer = ProviderAnswer(
        "ＱｉｎｇＱｕａｎ 保修三年",
        [{"url": "https://qingquan.example.other.example/", "domain": "qingquan.example"}],
        {}, 0,
    )
    context = AnalysisContext("清泉", ["QingQuan"], [], "qingquan.example", {"保修期": "两年"})
    result, error = asyncio.run(analyze_answer(MockLLM([original]), "保修多久？", "chatgpt", answer, context))
    assert error is None
    assert result["rank"] == 1 and result["sentiment"] == "positive"
    assert result["own_site_cited"] is result["rule_conflict"] is False
    assert result["accuracy"] == original["accuracy"]


@pytest.mark.parametrize(
    "platform,key,url,payload,response",
    [
        ("deepseek", "DEEPSEEK_API_KEY", "https://api.deepseek.com/chat/completions",
         {"response_format": {"type": "json_object"}},
         {"choices": [{"message": {"content": '{"valid": true}'}}]}),
        ("chatgpt", "OPENAI_API_KEY", "https://api.openai.com/v1/responses",
         {"text": {"format": {"type": "json_object"}}},
         {"output": [{"type": "message", "role": "assistant",
                      "content": [{"type": "output_text", "text": '{"valid": true}'}]}]}),
    ],
)
@respx.mock
def test_structured_llm_reuses_live_provider_transport_without_network(
    monkeypatch, platform, key, url, payload, response,
):
    monkeypatch.setenv("GEO_LIVE", "1")
    monkeypatch.setenv("GEO_LLM_PLATFORM", platform)
    monkeypatch.setenv(key, "test-key")
    route = respx.post(url).respond(json=response)
    llm = build_llm(mock_analysis)

    assert isinstance(llm, ProviderLLM)
    assert asyncio.run(llm.complete_json("test prompt", {"type": "object"})) == {"valid": True}
    assert route.called
    request = route.calls.last.request
    import json
    body = json.loads(request.content)
    assert all(body[key] == value for key, value in payload.items())
    assert "test prompt" in request.content.decode()
    assert "tools" not in body


def test_answer_analysis_migration_upgrade_and_downgrade(tmp_path, monkeypatch):
    backend = Path(__file__).resolve().parents[1]
    engine = app.db.make_engine(URL.create("sqlite", database=str(tmp_path / "migration.db")))
    monkeypatch.setattr(app.db, "engine", engine)
    config = Config(str(backend / "alembic.ini"))
    config.set_main_option("script_location", str(backend / "alembic"))

    command.upgrade(config, "0001")
    command.upgrade(config, "head")
    columns = {col["name"]: col for col in inspect(engine).get_columns("answer_analyses")}
    assert columns["sentiment"]["nullable"] and columns["data"]["nullable"]

    command.downgrade(config, "0001")
    columns = {col["name"]: col for col in inspect(engine).get_columns("answer_analyses")}
    assert not columns["sentiment"]["nullable"] and "data" not in columns
    engine.dispose()
