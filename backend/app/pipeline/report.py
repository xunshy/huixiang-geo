from collections import Counter, defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from statistics import mean

from pydantic import BaseModel

from .answer_analysis import AnalysisContext, Sentiment, brand_is_mentioned, domain, site_is_cited
from .competitor_matching import visible_answer_text
from .report_config import CITATION_SOURCES_LIMIT, CITATION_UNSUPPORTED_PLATFORMS, SCORE_WEIGHTS


@dataclass(frozen=True)
class ReportSample:
    platform: str
    stage: str
    mentioned: bool
    rank: int | None
    own_site_cited: bool
    competitors: frozenset[str]
    sentiment: Sentiment | None
    accuracy_ok: bool | None
    citation_urls: tuple[str, ...] = ()
    mock: bool = False


class SentimentDistribution(BaseModel):
    positive: float
    neutral: float
    negative: float


class ReportMetrics(BaseModel):
    mention_rate: float
    top1_rate: float
    avg_rank: float
    citation_rate: float | None
    sov: float
    sentiment: SentimentDistribution
    accuracy_rate: float


class PlatformMetrics(BaseModel):
    mention_rate: float
    citation_rate: float | None


class CitationSource(BaseModel):
    domain: str
    share: float


class ReportMeta(BaseModel):
    questions: int
    platforms: int
    samples: int
    answers: int
    collected_via: str
    citation_unsupported_platforms: list[str]


class RunReport(BaseModel):
    score: int
    metrics: ReportMetrics
    by_platform: dict[str, PlatformMetrics]
    matrix: dict[str, dict[str, float]]
    competitors_sov: dict[str, float]
    citation_sources: list[CitationSource]
    meta: ReportMeta


def report_sample(
    platform: str, stage: str, text: str, citation_urls: tuple[str, ...], mock: bool,
    context: AnalysisContext, *, mentioned: bool | None, rank: int | None,
    own_site_cited: bool | None, sentiment: Sentiment | None, accuracy: dict,
) -> ReportSample:
    visible_text = visible_answer_text(text)
    if mentioned is None:
        mentioned = brand_is_mentioned(visible_text, context)
    if own_site_cited is None:
        own_site_cited = site_is_cited({domain(url) for url in citation_urls}, context.own_domain)
    ok = accuracy.get("ok")
    checked = isinstance(ok, bool) and accuracy.get("checked", True)
    return ReportSample(
        platform=platform, stage=stage, mentioned=mentioned, rank=rank, own_site_cited=own_site_cited,
        # C4 rows stored LLM-only competitor results. Rule matching the original
        # text gives historical and current runs the same SOV definition.
        competitors=frozenset(context.competitor_matcher.matches(visible_text)),
        sentiment=sentiment, accuracy_ok=ok if checked else None,
        citation_urls=citation_urls, mock=mock,
    )


def _ratio(count: int, total: int) -> float:
    return count / total if total else 0.0


def _mention_rate(answers: Sequence[ReportSample]) -> float:
    return _ratio(sum(answer.mentioned for answer in answers), len(answers))


def _citation_rate(answers: Sequence[ReportSample]) -> float | None:
    capable = [answer for answer in answers if answer.platform not in CITATION_UNSUPPORTED_PLATFORMS]
    return _ratio(sum(answer.own_site_cited for answer in capable), len(capable)) if capable else None


def _citation_sources(answers: Sequence[ReportSample]) -> list[CitationSource]:
    counts = Counter(
        host.removeprefix("www.")
        for answer in answers if answer.platform not in CITATION_UNSUPPORTED_PLATFORMS
        for url in set(answer.citation_urls) if (host := domain(url))
    )
    total = counts.total()
    sources = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    return [
        CitationSource(domain=host, share=_ratio(count, total))
        for host, count in sources[:CITATION_SOURCES_LIMIT]
    ]


def _score(values: dict[str, float | None]) -> int:
    available = [(SCORE_WEIGHTS[key], value) for key, value in values.items() if value is not None]
    total_weight = sum(weight for weight, _ in available)
    weighted_sum = sum(weight * value for weight, value in available)
    return round(100 * weighted_sum / total_weight) if total_weight else 0


def calculate_report(
    answers: Sequence[ReportSample], *, platforms: Sequence[str], question_count: int,
    samples_per_question: int, competitor_names: Sequence[str],
) -> RunReport:
    brand_mentions = sum(answer.mentioned for answer in answers)
    ranks = [answer.rank for answer in answers if answer.mentioned and answer.rank is not None]
    sentiments = Counter(answer.sentiment for answer in answers if answer.mentioned and answer.sentiment)
    accuracy = [answer.accuracy_ok for answer in answers if answer.accuracy_ok is not None]
    competitor_mentions = Counter(dict.fromkeys(competitor_names, 0))
    for answer in answers:
        competitor_mentions.update(answer.competitors)
    total_mentions = brand_mentions + competitor_mentions.total()

    mention_rate = _mention_rate(answers)
    top1_rate = _ratio(ranks.count(1), len(answers))
    avg_rank = mean(ranks) if ranks else 0.0
    citation_rate = _citation_rate(answers)
    sov = _ratio(brand_mentions, total_mentions)
    sentiment = SentimentDistribution(
        positive=_ratio(sentiments["positive"], sentiments.total()),
        neutral=_ratio(sentiments["neutral"], sentiments.total()),
        negative=_ratio(sentiments["negative"], sentiments.total()),
    )
    accuracy_rate = _ratio(accuracy.count(True), len(accuracy))
    score = _score({
        "mention_rate": mention_rate, "top1_rate": top1_rate,
        "avg_rank": mention_rate / avg_rank if ranks else None, "citation_rate": citation_rate,
        "sov": sov, "sentiment": mention_rate * sentiment.positive if sentiments else None,
        "accuracy_rate": mention_rate * accuracy_rate if accuracy else None,
    })

    by_platform: dict[str, list[ReportSample]] = defaultdict(list)
    by_stage: dict[str, dict[str, list[ReportSample]]] = defaultdict(lambda: defaultdict(list))
    for answer in answers:
        by_platform[answer.platform].append(answer)
        by_stage[answer.platform][answer.stage].append(answer)

    if not answers:
        collected_via = "unavailable"
    elif all(answer.mock for answer in answers):
        collected_via = "MockProvider"
    elif any(answer.mock for answer in answers):
        collected_via = "mixed"
    else:
        collected_via = "official API"

    return RunReport(
        score=score,
        metrics=ReportMetrics(
            mention_rate=mention_rate, top1_rate=top1_rate, avg_rank=avg_rank,
            citation_rate=citation_rate, sov=sov, sentiment=sentiment, accuracy_rate=accuracy_rate,
        ),
        by_platform={
            platform: PlatformMetrics(
                mention_rate=_mention_rate(by_platform[platform]),
                citation_rate=_citation_rate(by_platform[platform]),
            )
            for platform in platforms
        },
        matrix={
            platform: {stage: _mention_rate(group) for stage, group in by_stage[platform].items()}
            for platform in platforms
        },
        competitors_sov={
            name: _ratio(count, total_mentions) for name, count in competitor_mentions.items()
        },
        citation_sources=_citation_sources(answers),
        meta=ReportMeta(
            questions=question_count, platforms=len(platforms), samples=samples_per_question,
            answers=len(answers), collected_via=collected_via,
            citation_unsupported_platforms=[
                platform for platform in platforms if platform in CITATION_UNSUPPORTED_PLATFORMS
            ],
        ),
    )
