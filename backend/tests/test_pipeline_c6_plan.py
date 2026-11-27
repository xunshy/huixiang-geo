import asyncio
import re
from copy import deepcopy

import pytest

from app.pipeline.answer_analysis import AnalysisContext
from app.pipeline.competitor_matching import Competitor
from app.pipeline.llm import MockLLM
from app.pipeline.plan_evidence import DetectionEvidence, GapQuestion, collect_signals, gap_priority
from app.pipeline.plan_gen import PlanInput, generate_plan
from app.pipeline.report import ReportSample, calculate_report
from app.pipeline.site_audit import SiteAudit


@pytest.fixture
def plan_data():
    context = AnalysisContext("清泉", [], [Competitor(name="沁源", aliases=["小沁"])], "example.com", {"废水比": "2:1"})
    citations = ("https://zhihu.com/post",)
    issue = {"fact": "废水比", "expected": "2:1", "stated": "3:1"}
    accuracy = {"checked": True, "ok": False, "issues": [issue]}
    rows = [
        DetectionEvidence("q_1", "租房怎么装净水器？", "discover", "chatgpt", "小沁", False, citations, {}),
        DetectionEvidence("q_1", "租房怎么装净水器？", "discover", "deepseek", "沁源", False, (), {}),
        DetectionEvidence("q_1", "租房怎么装净水器？", "discover", "doubao", "沁源", False, (), {}),
        DetectionEvidence("q_2", "租房选哪个牌子？", "choose_brand", "chatgpt", "小沁", False, (), {}),
        DetectionEvidence("q_3", "怎么降低耗水？", "solution", "chatgpt", "沁源", False, (), {}),
        DetectionEvidence("q_4", "废水比是多少？", "brand_check", "deepseek", "清泉、沁源", True, (), accuracy),
        DetectionEvidence("q_5", "复核数据", "brand_check", "chatgpt", "清泉", True, (), {
            "checked": True, "ok": False,
            "issues": [{**issue, "expected": "10:1"}, {**issue, "stated": "2:1"}],
        }),
    ]
    gaps, issues = collect_signals(rows, context)
    report = calculate_report(
        [ReportSample("chatgpt", "discover", False, None, False, frozenset({"沁源"}), None, None, citations)],
        platforms=["chatgpt"], question_count=5, samples_per_question=1, competitor_names=["沁源"],
    )
    audit = SiteAudit("missing", {}, "missing", "https://example.com/llms.txt", [], [])
    return PlanInput({"brand": "清泉"}, report, gaps, audit, issues, "example.com")


def _model_plan():
    return {
        "headline": "租房选购场景缺席",
        "gaps": [
            {"priority": 2, "title": "节水方案", "question_ids": ["q_3"], "evidence": "对比缺口"},
            {"priority": 1, "title": "租房场景", "question_ids": ["q_1", "q_2"], "evidence": "租房缺口"},
        ],
        "onsite": [{
            "action": "发布租房选购问答", "reason": "在chatgpt回答 q_2 时发现内容缺口 [question:q_2]",
            "answers_questions": ["q_2"], "effort": "中",
        }],
        "offsite": [{
            "channel": "zhihu.com", "action": "发布有依据的租房选购经验",
            "reason": "引用集中于该渠道 [source:zhihu.com]",
        }],
        "corrections": [{
            "fact": "废水比", "correct": "2:1", "wrong_in": ["deepseek"],
            "where_to_publish": "官网参数页", "reason": "更正可核实的参数 [accuracy:1]",
        }],
        "targets": {"mention_rate": 0.1, "citation_rate": 0.05, "sov": 0.1},
        "targets_note": "根据当前基线逐步改善。",
        "retest_after_days": 30,
    }


def test_plan_merges_themes_sorts_gaps_and_retries_with_specific_errors(plan_data):
    plan = _model_plan()
    broken = deepcopy(plan)
    broken["onsite"][0]["reason"] = "理由不明确 [question:q_x]"
    broken["gaps"][1]["priority"] = 3
    broken["corrections"][0]["wrong_in"] = ["chatgpt"]
    llm = MockLLM([broken, plan])

    result = asyncio.run(generate_plan(llm, plan_data))

    assert [gap.question_ids for gap in result.gaps] == [["q_1", "q_2"], ["q_3"]]
    assert "影响 2 个问题" in result.gaps[0].evidence
    assert "问题「租房怎么装净水器？」" in result.gaps[0].evidence
    assert "DeepSeek 提及沁源" in result.gaps[0].evidence
    assert "豆包 提及沁源" in result.gaps[0].evidence
    assert "在ChatGPT回答 「租房选哪个牌子？」 时" in result.onsite[0].reason
    assert "zhihu.com" in result.offsite[0].reason
    assert "DeepSeek 在「废水比是多少？」中回答为 3:1" in result.corrections[0].reason
    assert not any(re.search(r"q_\w+", text) for text in [
        *(gap.evidence for gap in result.gaps),
        *(item.reason for item in [*result.onsite, *result.offsite, *result.corrections]),
    ])
    assert set(plan_data.gaps) == {"q_1", "q_2", "q_3"}
    assert len(llm.calls) == 2
    assert "你是 GEO 顾问" in llm.calls[0][0]
    feedback = llm.calls[1][0].split("上次响应的校验错误：")[-1]
    assert "gaps[1].priority 应为 1" in feedback
    assert "question:q_x" in feedback
    assert "出错平台与核实数据不符" in feedback


def test_plan_schema_requires_reason_and_stops_after_two_retries(plan_data):
    plan = _model_plan()
    del plan["corrections"][0]["reason"]
    llm = MockLLM([plan, plan, plan])
    with pytest.raises(ValueError, match="after 3 attempts"):
        asyncio.run(generate_plan(llm, plan_data))
    assert len(llm.calls) == 3
    assert "corrections.0.reason" in llm.calls[-1][0]


def test_gap_priority_counts_unique_questions_and_uses_stages():
    questions = [GapQuestion(f"q_{i}", f"问题 {i}", "discover") for i in range(5)]
    assert gap_priority(questions, set()) == 1
    assert gap_priority(questions[:4], set()) == 3
    assert gap_priority(questions[:4], {"q_0"}) == 2
    assert gap_priority([GapQuestion("q", "比较", "compare")], set()) == 1
