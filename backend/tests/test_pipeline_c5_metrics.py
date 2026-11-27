from dataclasses import replace

import pytest

from app.pipeline.report import ReportSample, calculate_report


@pytest.fixture
def answers():
    return [
        ReportSample("chatgpt", "discover", True, 1, True, frozenset({"沁源"}), "positive", True, (
            "https://official.example/shop", "https://x.example/a", "https://x.example/a",
        )),
        ReportSample("chatgpt", "discover", False, None, False, frozenset({"沁源", "碧水"}), None, None, (
            "https://www.x.example/b",
        )),
        ReportSample("chatgpt", "compare", True, 3, False, frozenset({"碧水"}), "neutral", False, (
            "https://b.example/c",
        )),
        ReportSample("perplexity", "compare", True, 2, False, frozenset(), "negative", True, (
            "https://b.example/d",
        )),
        ReportSample("perplexity", "solution", False, None, True, frozenset(), None, None, (
            "https://official.example/faq",
        )),
        ReportSample("deepseek", "discover", True, None, True, frozenset({"沁源"}), "positive", False, (
            "https://ignore.example/a",
        )),
        ReportSample("kimi", "compare", False, None, False, frozenset(), None, None),
        ReportSample("qwen", "compare", True, 1, False, frozenset({"碧水"}), None, None),
    ]


def test_report_metrics_match_fixed_fixture(answers):
    report = calculate_report(
        answers, platforms=["chatgpt", "perplexity", "deepseek", "kimi", "qwen"],
        question_count=3, samples_per_question=2, competitor_names=["沁源", "碧水", "汇净"],
    )
    assert report.score == 42
    assert report.metrics.model_dump() == {
        "mention_rate": 5 / 8, "top1_rate": 2 / 8, "avg_rank": 1.75, "citation_rate": 2 / 5,
        "sov": 5 / 11, "sentiment": {"positive": 0.5, "neutral": 0.25, "negative": 0.25},
        "accuracy_rate": 0.5,
    }
    assert report.by_platform["chatgpt"].model_dump() == {"mention_rate": 2 / 3, "citation_rate": 1 / 3}
    assert report.by_platform["perplexity"].citation_rate == 1 / 2
    assert all(report.by_platform[p].citation_rate is None for p in ("deepseek", "kimi", "qwen"))
    assert report.matrix["chatgpt"] == {"discover": 0.5, "compare": 1.0}
    assert report.matrix["perplexity"] == {"compare": 1.0, "solution": 0.0}
    assert report.competitors_sov == {"沁源": 3 / 11, "碧水": 3 / 11, "汇净": 0}
    assert [item.model_dump() for item in report.citation_sources] == [
        {"domain": expected, "share": 1 / 3} for expected in ("b.example", "official.example", "x.example")
    ]
    assert report.meta.model_dump() == {
        "questions": 3, "platforms": 5, "samples": 2, "answers": 8, "collected_via": "official API",
        "citation_unsupported_platforms": ["deepseek", "kimi", "qwen"],
    }


def test_rare_top_ranked_mentions_cannot_outscore_wider_exposure():
    absent = ReportSample(
        "chatgpt", "discover", False, None, False, frozenset({"沁源"}), None, None,
    )
    perfect = replace(absent, mentioned=True, rank=1, sentiment="positive", accuracy_ok=True)
    weaker = replace(perfect, rank=3, sentiment="neutral", accuracy_ok=False)
    run = {
        "platforms": ["chatgpt"],
        "question_count": 96,
        "samples_per_question": 3,
        "competitor_names": ["沁源"],
    }
    low = calculate_report([perfect] * 2 + [absent] * 286, **run)
    high = calculate_report([weaker] * 144 + [absent] * 144, **run)

    assert low.metrics.mention_rate == 2 / 288
    assert low.metrics.avg_rank == low.metrics.sentiment.positive == low.metrics.accuracy_rate == 1
    assert high.metrics.mention_rate == 0.5
    assert low.score == 1
    assert high.score - low.score >= 15


def test_report_with_only_unsupported_platforms_excludes_citation_weight(answers):
    report = calculate_report(
        [answers[5]], platforms=["deepseek"], question_count=1, samples_per_question=1,
        competitor_names=["沁源"],
    )
    assert report.metrics.citation_rate is None
    assert report.by_platform["deepseek"].citation_rate is None
    assert report.citation_sources == []
    assert report.score == 57  # (0.25 + 0.15 * 0.5 + 0.10) / 0.75


def test_top_citation_shares_include_sources_outside_top_ten(answers):
    answer = replace(answers[0], citation_urls=tuple(f"https://src-{i:02}.example/" for i in range(11)))
    report = calculate_report(
        [answer], platforms=["chatgpt"], question_count=1, samples_per_question=1, competitor_names=[],
    )
    assert len(report.citation_sources) == 10
    assert report.citation_sources[-1].domain == "src-09.example"
    assert report.citation_sources[0].share == 1 / 11


def test_report_handles_empty_runs():
    report = calculate_report(
        [], platforms=["chatgpt", "deepseek"], question_count=3, samples_per_question=3,
        competitor_names=["沁源"],
    )
    assert report.score == 0
    assert report.metrics.citation_rate is None
    assert report.metrics.avg_rank == report.metrics.accuracy_rate == 0
    assert report.meta.answers == 0
    assert report.meta.collected_via == "unavailable"
    assert report.matrix == {"chatgpt": {}, "deepseek": {}}
