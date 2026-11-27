import asyncio
import json
from unittest.mock import AsyncMock

import httpx
import pytest

from app.providers import (
    ClaudeProvider,
    DoubaoProvider,
    GeminiProvider,
    KimiProvider,
    MockProvider,
    ProviderConfigurationError,
    ProviderError,
    QwenProvider,
    get_provider,
)
from app.providers.base import HTTPProvider

QUESTION = "租房怎么选净水器？"
ANSWER = "可以考虑清泉净水器。"
URL = "https://qingquan.example/filters"
CITATION = {"url": URL, "domain": "qingquan.example"}
MODELS = [
    (GeminiProvider, "GEMINI_MODEL", "gemini-2.5-flash"),
    (ClaudeProvider, "CLAUDE_MODEL", "claude-sonnet-4-6"),
    (DoubaoProvider, "DOUBAO_MODEL", "doubao-seed-2-1-pro-260915"),
    (KimiProvider, "KIMI_MODEL", "kimi-k2.5"),
    (QwenProvider, "QWEN_MODEL", "qwen-plus"),
]


def chat_response():
    return {
        "choices": [{
            "finish_reason": "stop",
            "message": {"role": "assistant", "content": ANSWER},
        }]
    }


def ark_response():
    return {
        "output": [{
            "type": "message",
            "role": "assistant",
            "content": [{
                "type": "output_text",
                "text": ANSWER,
                "annotations": [{"type": "url_citation", "url": URL}],
            }],
        }]
    }


@pytest.fixture(autouse=True)
def provider_environment(monkeypatch):
    monkeypatch.setenv("GEO_LIVE", "1")
    monkeypatch.delenv("GEO_MOCK_FIXTURE", raising=False)
    monkeypatch.delenv("DOUBAO_WEB_SEARCH", raising=False)
    for provider, model_env, _ in MODELS:
        monkeypatch.setenv(provider.api_key_env, f"test-{provider.platform}")
        monkeypatch.delenv(model_env, raising=False)
        monkeypatch.delenv(f"GEO_{provider.platform.upper()}_MAX_CONCURRENCY", raising=False)


@pytest.mark.parametrize(("provider_type", "model_env", "default_model"), MODELS)
def test_registration_default_model_and_override(
    provider_type, model_env, default_model, monkeypatch, respx_mock
):
    provider = get_provider(provider_type.platform)
    assert isinstance(provider, provider_type)
    assert isinstance(provider, HTTPProvider)
    if isinstance(provider, GeminiProvider):
        assert f"/{default_model}:generateContent" in provider.endpoint
    else:
        assert provider._payload(QUESTION)["model"] == default_model

    monkeypatch.setenv(model_env, "test-model-override")
    if isinstance(provider, GeminiProvider):
        assert "/test-model-override:generateContent" in provider.endpoint
    else:
        assert provider._payload(QUESTION)["model"] == "test-model-override"

    monkeypatch.setenv("GEO_LIVE", "0")
    mock = get_provider(provider_type.platform)
    assert isinstance(mock, MockProvider)
    assert mock.platform == provider_type.platform
    with pytest.raises(ProviderConfigurationError, match="GEO_LIVE=1"):
        asyncio.run(provider.ask(QUESTION))
    assert not respx_mock.calls


def test_gemini_returns_grounding_citations_and_excludes_reasoning(respx_mock):
    raw = {
        "candidates": [{
            "content": {"parts": [{"text": "internal", "thought": True}, {"text": ANSWER}]},
            "groundingMetadata": {
                "groundingChunks": [
                    {"web": {"uri": "https://unused.example"}},
                    None,
                    {"web": {"uri": URL}},
                ],
                "groundingSupports": [{"groundingChunkIndices": [2, 1, 2, 99, -1, True]}],
            },
        }]
    }
    route = respx_mock.post(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"
    ).respond(200, json=raw)

    result = asyncio.run(get_provider("gemini").ask(QUESTION))

    assert (result.text, result.citations, result.raw) == (ANSWER, [CITATION], raw)
    request = route.calls.last.request
    assert request.headers["x-goog-api-key"] == "test-gemini"
    assert "Authorization" not in request.headers
    assert not request.url.query
    assert json.loads(request.content) == {
        "contents": [{"role": "user", "parts": [{"text": QUESTION}]}],
        "tools": [{"google_search": {}}],
    }


def test_claude_uses_web_search_and_extracts_only_web_citations(respx_mock):
    raw = {
        "stop_reason": "end_turn",
        "content": [
            {"type": "thinking", "thinking": "internal"},
            {"type": "web_search_tool_result", "content": [{"url": "https://unused.example"}]},
            {"type": "text", "text": ANSWER, "citations": [
                {"type": "web_search_result_location", "url": URL},
                {"type": "page_location", "url": "https://not-a-web-citation.example"},
            ]},
        ],
    }
    route = respx_mock.post("https://api.anthropic.com/v1/messages").respond(200, json=raw)

    result = asyncio.run(get_provider("claude").ask(QUESTION))

    assert (result.text, result.citations, result.raw) == (ANSWER, [CITATION], raw)
    request = route.calls.last.request
    assert request.headers["x-api-key"] == "test-claude"
    assert request.headers["anthropic-version"] == "2023-06-01"
    assert "Authorization" not in request.headers
    assert json.loads(request.content) == {
        "model": "claude-sonnet-4-6",
        "max_tokens": 4096,
        "messages": [{"role": "user", "content": QUESTION}],
        "tools": [{"type": "web_search_20250305", "name": "web_search", "max_uses": 3}],
    }


def test_claude_resumes_paused_server_search(respx_mock):
    content = [{"type": "server_tool_use", "name": "web_search", "id": "srvtoolu_test"}]
    final = {"content": [{"type": "text", "text": ANSWER}], "stop_reason": "end_turn"}
    route = respx_mock.post(ClaudeProvider.endpoint).mock(side_effect=[
        httpx.Response(200, json={"content": content, "stop_reason": "pause_turn"}),
        httpx.Response(200, json=final),
    ])

    result = asyncio.run(get_provider("claude").ask(QUESTION))

    assert result.text == ANSWER
    assert route.call_count == 2
    assert json.loads(route.calls.last.request.content)["messages"] == [
        {"role": "user", "content": QUESTION},
        {"role": "assistant", "content": content},
    ]


@pytest.mark.parametrize("search_enabled", [True, False])
def test_doubao_ark_search_can_be_disabled_for_accounts_without_plugin(
    search_enabled, monkeypatch, respx_mock
):
    if not search_enabled:
        monkeypatch.setenv("DOUBAO_WEB_SEARCH", "0")
    raw = ark_response()
    if not search_enabled:
        raw["output"][0]["content"][0]["annotations"] = []
    route = respx_mock.post("https://ark.cn-beijing.volces.com/api/v3/responses").respond(200, json=raw)

    result = asyncio.run(get_provider("doubao").ask(QUESTION))

    assert (result.text, result.raw) == (ANSWER, raw)
    assert result.citations == ([CITATION] if search_enabled else [])
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer test-doubao"
    expected = {
        "model": "doubao-seed-2-1-pro-260915",
        "input": [{"role": "user", "content": [{"type": "input_text", "text": QUESTION}]}],
    }
    if search_enabled:
        expected["tools"] = [{"type": "web_search"}]
    assert json.loads(request.content) == expected


def test_kimi_replays_builtin_search_calls_and_retries_continuation(monkeypatch, respx_mock):
    arguments = '{ "query": "台式净水器" }'
    assistant = {
        "role": "assistant",
        "content": None,
        "reasoning_content": "需要搜索。",
        "tool_calls": [{
            "id": "search_1",
            "type": "function",
            "function": {"name": "$web_search", "arguments": arguments},
        }],
    }
    tool_response = {"choices": [{"finish_reason": "tool_calls", "message": assistant}]}
    final = chat_response()
    sleep = AsyncMock()
    monkeypatch.setattr("app.providers.base.sleep", sleep)
    route = respx_mock.post("https://api.moonshot.cn/v1/chat/completions").mock(side_effect=[
        httpx.Response(200, json=tool_response),
        httpx.Response(429),
        httpx.Response(200, json=final),
    ])

    result = asyncio.run(get_provider("kimi").ask(QUESTION))

    assert (result.text, result.citations, result.raw) == (ANSWER, [], final)
    assert route.call_count == 3
    sleep.assert_awaited_once_with(0.5)
    first, second, third = [item.request for item in route.calls]
    assert all(request.headers["Authorization"] == "Bearer test-kimi" for request in (first, second, third))
    first_payload = json.loads(first.content)
    assert first_payload == {
        "model": "kimi-k2.5",
        "messages": [{"role": "user", "content": QUESTION}],
        "tools": [{"type": "builtin_function", "function": {"name": "$web_search"}}],
    }
    assert json.loads(second.content) == json.loads(third.content) == {
        **first_payload,
        "messages": [
            *first_payload["messages"],
            assistant,
            {"role": "tool", "name": "$web_search", "tool_call_id": "search_1", "content": arguments},
        ],
    }


def test_kimi_rejects_unexpected_tool_without_followup(respx_mock):
    raw = {"choices": [{"finish_reason": "tool_calls", "message": {
        "role": "assistant",
        "tool_calls": [{"id": "unknown", "function": {"name": "unknown", "arguments": "{}"}}],
    }}]}
    route = respx_mock.post(KimiProvider.endpoint).respond(200, json=raw)

    with pytest.raises(ProviderError, match="unexpected tool call"):
        asyncio.run(get_provider("kimi").ask(QUESTION))
    assert route.call_count == 1


def test_qwen_enables_search_in_dashscope_compatible_mode(respx_mock):
    raw = chat_response()
    route = respx_mock.post(
        "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions"
    ).respond(200, json=raw)

    result = asyncio.run(get_provider("qwen").ask(QUESTION))

    assert (result.text, result.citations, result.raw) == (ANSWER, [], raw)
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer test-qwen"
    assert json.loads(request.content) == {
        "model": "qwen-plus",
        "messages": [{"role": "user", "content": QUESTION}],
        "enable_search": True,
    }


def test_mock_fixture_replays_mentions_citations_and_platform_overrides(
    monkeypatch, tmp_path, respx_mock
):
    fixture_root = tmp_path / "tests" / "fixtures"
    fixture_root.mkdir(parents=True)
    fixture = {
        "default": {"text": ANSWER, "citations": [URL, {"url": URL}]},
        "platforms": {"gemini": {"text": "可以考虑其他品牌。", "citations": []}},
    }
    (fixture_root / "e2e.json").write_text(json.dumps(fixture, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr("app.providers.mock._FIXTURE_ROOT", fixture_root)
    monkeypatch.setenv("GEO_MOCK_FIXTURE", "e2e.json")
    monkeypatch.setenv("GEO_LIVE", "0")

    qwen = get_provider("qwen")
    result = asyncio.run(qwen.ask(QUESTION))
    assert result.text == ANSWER
    assert result.citations == [CITATION]
    assert result.raw == {"mock": True, "platform": "qwen", "fixture": "e2e.json"}
    result.citations[0]["domain"] = "mutated.example"
    assert asyncio.run(qwen.ask(QUESTION)).citations == [CITATION]

    gemini = asyncio.run(get_provider("gemini").ask(QUESTION))
    assert gemini.text == "可以考虑其他品牌。"
    assert gemini.citations == []
    assert not respx_mock.calls


@pytest.mark.parametrize("fixture_name", ["../outside.json", "missing.json"])
def test_mock_fixture_reports_invalid_paths(monkeypatch, tmp_path, fixture_name):
    monkeypatch.setattr("app.providers.mock._FIXTURE_ROOT", tmp_path)
    with pytest.raises(ProviderConfigurationError, match="fixture"):
        MockProvider(fixture_name=fixture_name)
