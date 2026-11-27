import asyncio
import json
from unittest.mock import AsyncMock, call

import httpx
import pytest

from app.providers import (
    ChatGPTProvider,
    DeepSeekProvider,
    MockProvider,
    PerplexityProvider,
    ProviderConfigurationError,
    ProviderError,
    get_provider,
)

QUESTION = "租房怎么选净水器？"
DEEPSEEK_RESPONSE = {
    "id": "deepseek-test",
    "choices": [{"message": {"role": "assistant", "content": "可以考虑台式净水器。"}}],
}


def assistant_message(*parts):
    return {"type": "message", "role": "assistant", "content": list(parts)}


def output_text(text, annotations=()):
    return {"type": "output_text", "text": text, "annotations": list(annotations)}


@pytest.fixture(autouse=True)
def provider_environment(monkeypatch):
    monkeypatch.setenv("GEO_LIVE", "1")
    for provider in (ChatGPTProvider, DeepSeekProvider, PerplexityProvider):
        monkeypatch.setenv(provider.api_key_env, f"test-{provider.platform}")
        monkeypatch.delenv(f"GEO_{provider.platform.upper()}_MAX_CONCURRENCY", raising=False)
    monkeypatch.delenv("OPENAI_MODEL", raising=False)
    monkeypatch.delenv("DEEPSEEK_MODEL", raising=False)


def test_chatgpt_sends_web_search_and_reads_answer_annotations(respx_mock):
    url = "https://EXAMPLE.com/filters"
    text = "可以考虑台式净水器。"
    raw = {
        "output": [
            {"type": "web_search_call", "action": {"sources": [{"url": "https://unused.example"}]}},
            assistant_message(
                output_text(text, [
                    {"type": "url_citation", "url": url},
                    {"type": "url_citation", "url": "javascript:alert(1)"},
                    {"type": "file_citation", "url": "https://not-a-web-citation.example"},
                ]),
                output_text("请关注滤芯价格。", [{"type": "url_citation", "url": url}]),
            ),
        ],
    }
    route = respx_mock.post("https://api.openai.com/v1/responses").respond(200, json=raw)

    answer = asyncio.run(get_provider("chatgpt").ask(QUESTION))

    assert answer.text == f"{text}\n请关注滤芯价格。"
    assert answer.citations == [{"url": url, "domain": "example.com"}]
    assert answer.raw == raw
    assert answer.latency_ms >= 0
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer test-chatgpt"
    assert json.loads(request.content) == {
        "model": "gpt-5.4-mini",
        "input": QUESTION,
        "tools": [{"type": "web_search"}],
        "tool_choice": "required",
        "store": False,
    }


def test_perplexity_returns_only_referenced_sources(respx_mock):
    text = "推荐台式净水器[2][1]，注意滤芯价格[2]。其他编号[99]。"
    first_url, second_url = "https://one.example/page", "https://two.example/page"
    raw = {
        "output": [
            {"type": "search_results", "results": [{"id": 2, "url": second_url}]},
            {"type": "search_results", "results": [
                {"id": 3, "url": "https://unused.example"},
                {"id": 1, "url": first_url},
            ]},
            assistant_message(output_text(text)),
        ],
    }
    route = respx_mock.post("https://api.perplexity.ai/v1/agent").respond(200, json=raw)

    answer = asyncio.run(get_provider("perplexity").ask(QUESTION))

    assert answer.text == text
    assert answer.citations == [
        {"url": second_url, "domain": "two.example"},
        {"url": first_url, "domain": "one.example"},
    ]
    assert answer.raw == raw
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer test-perplexity"
    assert json.loads(request.content) == {
        "input": QUESTION,
        "effort": "fast",
        "tools": [{"type": "web_search"}],
    }


def test_deepseek_returns_original_message_and_raw(respx_mock):
    route = respx_mock.post("https://api.deepseek.com/chat/completions").respond(
        200, json=DEEPSEEK_RESPONSE
    )

    answer = asyncio.run(get_provider("deepseek").ask(QUESTION))

    assert answer.text == "可以考虑台式净水器。"
    assert answer.citations == []
    assert answer.raw == DEEPSEEK_RESPONSE
    request = route.calls.last.request
    assert request.headers["Authorization"] == "Bearer test-deepseek"
    assert json.loads(request.content) == {
        "model": "deepseek-flash",
        "messages": [{"role": "user", "content": QUESTION}],
        "thinking": {"type": "disabled"},
    }


def test_mock_is_default_and_live_calls_are_blocked(monkeypatch, respx_mock):
    monkeypatch.delenv("GEO_LIVE")
    monkeypatch.delenv("GEO_MOCK_FIXTURE", raising=False)
    provider = get_provider("chatgpt")
    assert isinstance(provider, MockProvider)
    answer = asyncio.run(provider.ask(QUESTION))
    assert answer.text == f"[MockProvider] {QUESTION}"
    assert answer.raw == {"mock": True, "platform": "chatgpt"}
    assert answer.citations == []

    with pytest.raises(ProviderConfigurationError, match="GEO_LIVE=1"):
        asyncio.run(ChatGPTProvider().ask(QUESTION))
    assert not respx_mock.calls


def test_missing_api_key_is_detected_before_http(monkeypatch, respx_mock):
    monkeypatch.delenv("OPENAI_API_KEY")
    with pytest.raises(ProviderConfigurationError, match="OPENAI_API_KEY"):
        asyncio.run(ChatGPTProvider().ask(QUESTION))
    assert not respx_mock.calls


def test_transient_http_and_transport_failures_retry_with_exponential_backoff(
    monkeypatch, respx_mock
):
    sleep = AsyncMock()
    monkeypatch.setattr("app.providers.base.sleep", sleep)
    route = respx_mock.post(DeepSeekProvider.endpoint)
    route.side_effect = [
        httpx.Response(429),
        httpx.ConnectError("connection lost"),
        httpx.Response(503),
        httpx.Response(200, json=DEEPSEEK_RESPONSE),
    ]

    answer = asyncio.run(DeepSeekProvider().ask(QUESTION))

    assert answer.raw == DEEPSEEK_RESPONSE
    assert route.call_count == 4
    assert sleep.await_args_list == [call(0.5), call(1.0), call(2.0)]


def test_each_attempt_has_a_total_timeout(monkeypatch, respx_mock):
    sleep = AsyncMock()
    monkeypatch.setattr("app.providers.base.sleep", sleep)
    attempts = 0

    async def slow_response(request):
        nonlocal attempts
        attempts += 1
        await asyncio.Event().wait()

    respx_mock.post(DeepSeekProvider.endpoint).mock(side_effect=slow_response)
    with pytest.raises(ProviderError, match="timed out after 4 attempts"):
        asyncio.run(DeepSeekProvider(timeout_seconds=0.15).ask(QUESTION))

    assert attempts == 4
    assert sleep.await_count == 3


@pytest.mark.parametrize(
    ("response", "message"),
    [
        (httpx.Response(401, json={"message": "upstream error body"}), "HTTP 401"),
        (httpx.Response(200, text="not json"), "invalid JSON"),
        (httpx.Response(200, json={"choices": []}), "did not contain answer text"),
    ],
)
def test_non_retryable_failures(respx_mock, response, message):
    route = respx_mock.post(DeepSeekProvider.endpoint).mock(return_value=response)
    with pytest.raises(ProviderError, match=message) as exc:
        asyncio.run(DeepSeekProvider().ask(QUESTION))

    assert "upstream error body" not in str(exc.value)
    assert route.call_count == 1


def test_concurrency_limit_is_shared_by_platform_but_independent_between_platforms(
    monkeypatch, respx_mock
):
    monkeypatch.setenv("GEO_DEEPSEEK_MAX_CONCURRENCY", "1")

    async def scenario():
        deepseek_started = asyncio.Event()
        release_deepseek = asyncio.Event()
        deepseek_requests = 0

        async def deepseek_response(request):
            nonlocal deepseek_requests
            deepseek_requests += 1
            deepseek_started.set()
            await release_deepseek.wait()
            return httpx.Response(200, json=DEEPSEEK_RESPONSE)

        respx_mock.post(DeepSeekProvider.endpoint).mock(side_effect=deepseek_response)
        respx_mock.post(ChatGPTProvider.endpoint).respond(
            200, json={"output": [assistant_message(output_text("测试回答"))]}
        )

        first = asyncio.create_task(get_provider("deepseek").ask(QUESTION))
        await deepseek_started.wait()
        second = asyncio.create_task(get_provider("deepseek").ask(QUESTION))
        try:
            await asyncio.sleep(0)
            answer = await get_provider("chatgpt").ask(QUESTION)
            assert answer.text == "测试回答"
            assert deepseek_requests == 1
        finally:
            release_deepseek.set()
            await asyncio.gather(first, second)

        assert deepseek_requests == 2

    asyncio.run(asyncio.wait_for(scenario(), timeout=3))
