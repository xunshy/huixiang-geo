import json
import os
from collections import deque
from collections.abc import Callable, Iterable
from copy import deepcopy
from pathlib import Path
from typing import Any, Protocol

from jinja2 import Environment, FileSystemLoader, StrictUndefined

from app.providers import ChatGPTProvider, DeepSeekProvider, ProviderConfigurationError, live_enabled

JsonObject = dict[str, Any]
MockResponse = Callable[[], JsonObject]

_templates = Environment(
    loader=FileSystemLoader(Path(__file__).resolve().parents[1] / "prompts"),
    undefined=StrictUndefined,
    autoescape=False,
)


def render_prompt(template: str, **context: Any) -> str:
    return _templates.get_template(template).render(**context)


class LLM(Protocol):
    async def complete_json(self, prompt: str, schema: JsonObject) -> JsonObject:
        """Return a decoded JSON object for the supplied JSON Schema."""
        ...


class MockLLM:
    """Replay JSON responses in order and keep the requests for assertions."""

    def __init__(
        self, responses: Iterable[JsonObject] = (), *, fallback: MockResponse | None = None
    ) -> None:
        self._responses = deque(deepcopy(response) for response in responses)
        self._fallback = fallback
        self.calls: list[tuple[str, JsonObject]] = []

    async def complete_json(self, prompt: str, schema: JsonObject) -> JsonObject:
        self.calls.append((prompt, deepcopy(schema)))
        if self._responses:
            return self._responses.popleft()
        if self._fallback is not None:
            return self._fallback()
        raise AssertionError("MockLLM has no remaining responses")


class _ChatGPTJSON(ChatGPTProvider):
    def _payload(self, question: str) -> JsonObject:
        payload = super()._payload(question)
        payload.pop("tools", None)
        payload.pop("tool_choice", None)
        payload["text"] = {"format": {"type": "json_object"}}
        return payload


class _DeepSeekJSON(DeepSeekProvider):
    def _payload(self, question: str) -> JsonObject:
        return {**super()._payload(question), "response_format": {"type": "json_object"}}


class ProviderLLM:
    def __init__(self, platform: str) -> None:
        adapters = {"chatgpt": _ChatGPTJSON, "deepseek": _DeepSeekJSON}
        if platform not in adapters:
            raise ProviderConfigurationError("GEO_LLM_PLATFORM must be chatgpt or deepseek")
        self.provider = adapters[platform]()

    async def complete_json(self, prompt: str, schema: JsonObject) -> JsonObject:
        answer = await self.provider.ask(
            f"{prompt}\n\nReturn a JSON object matching this JSON Schema:\n"
            f"{json.dumps(schema, ensure_ascii=False)}"
        )
        text = answer.text.strip()
        if text.startswith(("```json\n", "```\n")) and text.endswith("```"):
            text = text.split("\n", 1)[1][:-3].strip()
        data = json.loads(text)
        if not isinstance(data, dict):
            raise json.JSONDecodeError("Expected a JSON object", text, 0)
        return data


def build_llm(mock_response: MockResponse) -> LLM:
    if not live_enabled():
        return MockLLM(fallback=mock_response)
    default = "deepseek" if os.getenv("DEEPSEEK_API_KEY") and not os.getenv("OPENAI_API_KEY") else "chatgpt"
    return ProviderLLM(os.getenv("GEO_LLM_PLATFORM") or default)
