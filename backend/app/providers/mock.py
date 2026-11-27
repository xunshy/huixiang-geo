import json
import os
from pathlib import Path

from .base import (
    BaseProvider,
    Citation,
    ProviderAnswer,
    ProviderConfigurationError,
    json_object,
    normalize_citations,
)

_FIXTURE_ROOT = Path(__file__).resolve().parents[2] / "tests" / "fixtures"


class MockProvider(BaseProvider):
    """Replay a JSON answer from tests/fixtures when GEO_MOCK_FIXTURE is set.

    The file has a "default" answer and optional "platforms" overrides keyed
    by provider ID. Each answer has "text" and an optional "citations" array
    of URLs or objects with a "url" field.
    """

    def __init__(self, platform: str = "mock", *, fixture_name: str | None = None):
        self.platform = platform
        if fixture_name is None:
            fixture_name = os.getenv("GEO_MOCK_FIXTURE")
        self._fixture_name = fixture_name
        self._fixture_answer = (
            _load_answer(fixture_name, platform) if fixture_name else None
        )

    async def ask(self, question: str) -> ProviderAnswer:
        raw = {"mock": True, "platform": self.platform}
        if self._fixture_answer is not None:
            text, citations = self._fixture_answer
            raw["fixture"] = self._fixture_name
            return ProviderAnswer(
                text=text,
                citations=[citation.copy() for citation in citations],
                raw=raw,
                latency_ms=0,
            )
        return ProviderAnswer(
            text=f"[MockProvider] {question}",
            citations=[],
            raw=raw,
            latency_ms=0,
        )


def _load_answer(fixture_name: str, platform: str) -> tuple[str, list[Citation]]:
    relative_path = Path(fixture_name)
    if relative_path.anchor:
        raise ProviderConfigurationError("mock: fixture must be relative to tests/fixtures")
    try:
        root = _FIXTURE_ROOT.resolve()
        fixture = (root / relative_path).resolve()
        if not fixture.is_relative_to(root):
            raise ProviderConfigurationError("mock: fixture must be relative to tests/fixtures")
        data = json_object(json.loads(fixture.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        raise ProviderConfigurationError("mock: unable to read fixture JSON") from None

    platforms = json_object(data.get("platforms"))
    answer = json_object(platforms.get(platform, data.get("default")))
    text = answer.get("text")
    if not isinstance(text, str) or not text.strip():
        raise ProviderConfigurationError(f"mock: fixture answer for {platform} needs text")
    citations = answer.get("citations", [])
    if not isinstance(citations, list):
        raise ProviderConfigurationError(f"mock: fixture citations for {platform} must be an array")
    urls = [citation.get("url") if isinstance(citation, dict) else citation for citation in citations]
    return text, list(normalize_citations(urls))
