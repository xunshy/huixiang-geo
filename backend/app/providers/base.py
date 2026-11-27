import asyncio
import os
from abc import ABC, abstractmethod
from asyncio import sleep
from collections.abc import Iterable, Iterator
from dataclasses import dataclass
from math import isfinite
from time import monotonic
from typing import Any, ClassVar, TypedDict
from urllib.parse import urlsplit
from weakref import WeakValueDictionary

import httpx


class Citation(TypedDict):
    url: str
    domain: str


@dataclass
class ProviderAnswer:
    text: str
    citations: list[Citation]
    raw: dict[str, Any]
    latency_ms: int


class ProviderError(RuntimeError):
    """A provider failure safe to record in a run's error list."""


class ProviderConfigurationError(ProviderError):
    """The provider is disabled or its configuration is invalid."""


@dataclass
class _PlatformLimit:
    concurrency: int
    slots: asyncio.Semaphore


# A request keeps its limit alive while queued, in flight, or backing off.
_platform_limits: WeakValueDictionary[tuple[asyncio.AbstractEventLoop, str], _PlatformLimit] = (
    WeakValueDictionary()
)


class BaseProvider(ABC):
    platform: str

    @abstractmethod
    async def ask(self, question: str) -> ProviderAnswer:
        """Submit one question and return the original answer and citations."""


def live_enabled() -> bool:
    return os.getenv("GEO_LIVE") == "1"


class HTTPProvider(BaseProvider):
    """Apply a platform-wide concurrency limit within each event loop."""

    endpoint: ClassVar[str]
    api_key_env: ClassVar[str]
    retry_delays: ClassVar[tuple[float, ...]] = (0.5, 1.0, 2.0)

    def __init__(self, *, timeout_seconds: float = 60.0, max_concurrency: int | None = None):
        concurrency_env = f"GEO_{self.platform.upper()}_MAX_CONCURRENCY"
        if max_concurrency is None:
            try:
                max_concurrency = int(os.getenv(concurrency_env, "3"))
            except ValueError:
                raise ProviderConfigurationError(
                    f"{concurrency_env} must be a positive integer"
                ) from None
        if max_concurrency < 1:
            raise ProviderConfigurationError(f"{self.platform}: concurrency must be at least 1")
        if not isfinite(timeout_seconds) or timeout_seconds <= 0:
            raise ProviderConfigurationError(f"{self.platform}: timeout must be finite and positive")
        self.timeout_seconds = timeout_seconds
        self.max_concurrency = max_concurrency

    @abstractmethod
    def _payload(self, question: str) -> dict[str, Any]:
        ...

    @abstractmethod
    def _parse(self, raw: dict[str, Any]) -> tuple[str, Iterable[object]]:
        ...

    def _headers(self, api_key: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {api_key}"}

    async def ask(self, question: str) -> ProviderAnswer:
        if not live_enabled():
            raise ProviderConfigurationError(f"{self.platform}: live requests require GEO_LIVE=1")
        api_key = os.getenv(self.api_key_env, "").strip()
        if not api_key:
            raise ProviderConfigurationError(f"{self.platform}: missing {self.api_key_env}")

        started = monotonic()
        raw = await self._complete(api_key, self._payload(question))
        text, urls = self._parse(raw)
        if not text.strip():
            raise ProviderError(f"{self.platform}: response did not contain answer text")
        return ProviderAnswer(
            text=text,
            citations=list(normalize_citations(urls)),
            raw=raw,
            latency_ms=round((monotonic() - started) * 1000),
        )

    async def _complete(self, api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        return await self._request_json(api_key, payload)

    async def _request_json(self, api_key: str, payload: dict[str, Any]) -> dict[str, Any]:
        response = await self._request(api_key, payload)
        try:
            raw = response.json()
        except ValueError:
            raise ProviderError(f"{self.platform}: invalid JSON response") from None
        if not isinstance(raw, dict):
            raise ProviderError(f"{self.platform}: expected a JSON object")
        return raw

    async def _request(self, api_key: str, payload: dict[str, Any]) -> httpx.Response:
        key = (asyncio.get_running_loop(), self.platform)
        limit = _platform_limits.get(key)
        if limit is None:
            limit = _PlatformLimit(self.max_concurrency, asyncio.Semaphore(self.max_concurrency))
            _platform_limits[key] = limit
        elif limit.concurrency != self.max_concurrency:
            raise ProviderConfigurationError(
                f"{self.platform}: concurrent requests must use the same concurrency limit"
            )

        for attempt in range(len(self.retry_delays) + 1):
            if attempt:
                await sleep(self.retry_delays[attempt - 1])
            try:
                async with limit.slots, asyncio.timeout(self.timeout_seconds):
                    async with httpx.AsyncClient(timeout=self.timeout_seconds) as client:
                        response = await client.post(
                            self.endpoint,
                            json=payload,
                            headers=self._headers(api_key),
                        )
            except (TimeoutError, httpx.TimeoutException):
                failure = "request timed out"
            except httpx.TransportError:
                failure = "transport error"
            else:
                if response.is_success:
                    return response
                status = response.status_code
                failure = f"HTTP {status}"
                if status not in (408, 429) and status < 500:
                    raise ProviderError(f"{self.platform}: {failure}")
        raise ProviderError(f"{self.platform}: {failure} after {attempt + 1} attempts")


def json_objects(value: object) -> Iterator[dict[str, Any]]:
    if isinstance(value, list):
        yield from (item for item in value if isinstance(item, dict))


def json_object(value: object) -> dict[str, Any]:
    return value if isinstance(value, dict) else {}


def chat_choice(raw: dict[str, Any]) -> dict[str, Any]:
    return next(json_objects(raw.get("choices")), {})


def output_text_parts(raw: dict[str, Any]) -> Iterator[dict[str, Any]]:
    for item in json_objects(raw.get("output")):
        if item.get("type") == "message" and item.get("role") == "assistant":
            for part in json_objects(item.get("content")):
                if part.get("type") == "output_text" and isinstance(part.get("text"), str):
                    yield part


def responses_answer(raw: dict[str, Any]) -> tuple[str, list[object]]:
    parts = list(output_text_parts(raw))
    urls = [
        annotation.get("url")
        for part in parts
        for annotation in json_objects(part.get("annotations"))
        if annotation.get("type") == "url_citation"
    ]
    return "\n".join(part["text"] for part in parts), urls


def normalize_citations(urls: Iterable[object]) -> Iterator[Citation]:
    seen: set[str] = set()
    for url in urls:
        if not isinstance(url, str) or url in seen:
            continue
        try:
            parsed = urlsplit(url)
        except ValueError:
            continue
        if parsed.scheme in ("http", "https") and parsed.hostname and parsed.username is None:
            seen.add(url)
            yield {"url": url, "domain": parsed.hostname}
