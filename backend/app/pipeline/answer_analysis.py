import json
from dataclasses import dataclass, field
from typing import Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, PositiveInt, ValidationError

from app.providers import ProviderAnswer, ProviderError

from .competitor_matching import CompetitorInput, CompetitorMatcher, visible_answer_text
from .llm import LLM, JsonObject, render_prompt
from .question_gen import _brand_pattern

Sentiment = Literal["positive", "neutral", "negative"]


class _Structured(BaseModel):
    model_config = ConfigDict(strict=True)


class _Competitor(_Structured):
    name: str
    rank: PositiveInt | None
    sentiment: Sentiment | None


class _Issue(_Structured):
    fact: str
    expected: str
    stated: str
    evidence: str


class _Accuracy(_Structured):
    checked: bool
    ok: bool | None
    issues: list[_Issue]


class _Analysis(_Structured):
    mentioned: bool
    rank: PositiveInt | None
    recommended: bool
    sentiment: Sentiment | None
    own_site_cited: bool
    competitors: list[_Competitor]
    other_brands: list[str]
    accuracy: _Accuracy
    evidence: dict[str, str]
    summary: str


def domain(url: str) -> str:
    try:
        parsed = urlsplit(url)
        if parsed.scheme in {"http", "https"} and parsed.username is None:
            return (parsed.hostname or "").rstrip(".").encode("idna").decode("ascii").lower()
    except ValueError:
        pass
    return ""


def brand_is_mentioned(visible_text: str, context: "AnalysisContext") -> bool:
    return any(
        _brand_pattern(name).search(visible_text)
        for name in (context.brand, *context.aliases) if name.strip()
    )


def site_is_cited(cited_domains: set[str], own_domain: str) -> bool:
    own_domain = own_domain.removeprefix("www.")
    return bool(own_domain) and any(
        cited == own_domain or cited.endswith(f".{own_domain}") for cited in cited_domains
    )


@dataclass(frozen=True)
class AnalysisContext:
    brand: str
    aliases: list[str]
    competitors: list[CompetitorInput]
    own_domain: str
    facts: dict[str, str]
    competitor_matcher: CompetitorMatcher = field(init=False)

    def __post_init__(self) -> None:
        object.__setattr__(self, "competitor_matcher", CompetitorMatcher.build(self.competitors))


def mock_analysis() -> JsonObject:
    return {
        "mentioned": False, "rank": None, "recommended": False, "sentiment": None,
        "own_site_cited": False, "competitors": [], "other_brands": [],
        "accuracy": {"checked": False, "ok": None, "issues": []},
        "evidence": {}, "summary": "MockLLM fixture",
    }


async def analyze_answer(
    llm: LLM, question: str, platform: str, answer: ProviderAnswer, context: AnalysisContext,
) -> tuple[JsonObject, str | None]:
    visible_text = visible_answer_text(answer.text)
    mentioned = brand_is_mentioned(visible_text, context)
    matcher = context.competitor_matcher
    competitor_names = matcher.matches(visible_text)
    matched_competitors = {
        name: {"name": name, "rank": None, "sentiment": None} for name in sorted(competitor_names)
    }
    own_domain = context.own_domain.removeprefix("www.")
    cited_domains = {domain(citation["url"]) for citation in answer.citations}
    own_site_cited = site_is_cited(cited_domains, own_domain)
    result = {
        "mentioned": mentioned, "own_site_cited": own_site_cited, "rank": None,
        "sentiment": None, "competitors": list(matched_competitors.values()),
        "rule_conflict": False, "data": None,
        "accuracy": {"checked": False, "ok": None, "issues": []},
    }
    prompt = render_prompt(
        "answer_analysis.md", question=question, platform=platform, answer_text=answer.text,
        citations=json.dumps(answer.citations, ensure_ascii=False), brand=context.brand,
        aliases=json.dumps(context.aliases, ensure_ascii=False),
        competitors=json.dumps(
            [item.model_dump() for item in matcher.competitors], ensure_ascii=False,
        ),
        own_domains=json.dumps([own_domain] if own_domain else []),
        facts=json.dumps(context.facts, ensure_ascii=False),
    )
    try:
        result["data"] = await llm.complete_json(prompt, _Analysis.model_json_schema())
        analysis = _Analysis.model_validate(result["data"])
    except ProviderError as exc:
        return result, str(exc)
    except (ValidationError, ValueError):
        return result, "LLM response did not match the answer analysis schema"
    except Exception:
        return result, "Answer analysis could not be completed"

    llm_names = set()
    for competitor in analysis.competitors:
        name = matcher.canonical_name(competitor.name)
        llm_names.add(name or competitor.name)
        if name in matched_competitors:
            match = matched_competitors[name]
            if match["rank"] is None or (
                competitor.rank is not None and competitor.rank < match["rank"]
            ):
                match.update(rank=competitor.rank, sentiment=competitor.sentiment)

    result.update(
        rank=analysis.rank if mentioned else None,
        sentiment=analysis.sentiment if mentioned else None,
        accuracy=analysis.accuracy.model_dump() if context.facts else result["accuracy"],
        rule_conflict=(
            analysis.mentioned != mentioned or analysis.own_site_cited != own_site_cited
            or llm_names != competitor_names
        ),
    )
    return result, None
