import asyncio

from app.pipeline.answer_analysis import AnalysisContext, analyze_answer, mock_analysis
from app.pipeline.competitor_matching import Competitor
from app.pipeline.llm import MockLLM
from app.providers import ProviderAnswer


def test_competitor_rules_match_aliases_and_llm_only_enriches_matches():
    context = AnalysisContext(
        "清泉", [], [Competitor(name="沁源", aliases=["Qin Yuan", "小沁"]), "碧水", "汇净"],
        "brand.example", {},
    )
    answer = ProviderAnswer(
        "小沁、ＱＩＮ ＹＵＡＮ 和 碧水 都值得看。https://brand.example/汇净", [], {}, 0
    )
    data = {
        **mock_analysis(),
        "competitors": [
            {"name": "QIN YUAN", "rank": 1, "sentiment": "positive"},
            {"name": "汇净", "rank": 2, "sentiment": "neutral"},
        ],
    }
    llm = MockLLM([data])
    result, error = asyncio.run(analyze_answer(llm, "怎么选？", "chatgpt", answer, context))

    assert error is None
    assert {item["name"]: item for item in result["competitors"]} == {
        "沁源": {"name": "沁源", "rank": 1, "sentiment": "positive"},
        "碧水": {"name": "碧水", "rank": None, "sentiment": None},
    }
    assert result["rule_conflict"] is True
    assert result["data"] == data
    assert '"aliases": ["Qin Yuan", "小沁"]' in llm.calls[0][0]


def test_competitor_matches_survive_invalid_llm_output():
    context = AnalysisContext("清泉", [], ["碧水"], "brand.example", {})
    answer = ProviderAnswer("听说过碧水", [], {}, 0)
    result, error = asyncio.run(analyze_answer(MockLLM([{}]), "怎么选？", "chatgpt", answer, context))
    assert error
    assert result["competitors"] == [{"name": "碧水", "rank": None, "sentiment": None}]
