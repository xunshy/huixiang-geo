import asyncio
import json

import httpx
import pytest
import respx

from app.pipeline.brand_profile import BrandProfile, generate_brand_profile
from app.pipeline.crawl import CrawledPage, crawl_site
from app.pipeline.llm import MockLLM
from app.pipeline.question_gen import generate_questions


SITE = "https://example.com/"
STAGES = ["discover", "solution", "compare", "choose_brand", "brand_check"]


def _profile(brand="清泉", product="净水器", audience="租客", text="换滤芯"):
    return {
        "brand": brand,
        "aliases": ["Clear Spring"],
        "business": f"提供{product}",
        "products": [{"name": product, "category": None, "key_specs": {}}],
        "selling_points": [],
        "audience": [audience],
        "pain_points": [text],
        "scenarios": [],
        "price_range": None,
        "regions": [],
        "facts": [{"key": "保修期", "value": "两年", "source_url": SITE}],
        "missing": [],
    }


def _questions(texts):
    return {
        "personas": [{"id": "p1", "name": "日常使用者", "context": "第一次购买"}],
        "questions": [
            {
                "text": text,
                "stage": stage,
                "persona_id": "p1",
                "branded": stage == "brand_check",
                "intent": "选购前了解",
                "constraint": None,
            }
            for stage, text in zip(STAGES, texts, strict=True)
        ],
    }


WATER = (
    "家里烧水壶都是水垢怎么办？",
    "租房不打孔有办法装净水器吗？",
    "超滤和反渗透哪个更省钱？",
    "预算两千选哪个净水器牌子？",
    "清泉的净水器保修多久？",
)


@pytest.mark.parametrize(
    "brand,industry,audience,pain,texts",
    [
        ("清泉", "家用净水器", "租客", "水垢太多", WATER),
        (
            "轻眠", "床垫", "侧睡者", "肩膀疼",
            (
                "每天侧睡醒来肩膀疼怎么办？", "床太硬只加一层垫子行吗？",
                "侧睡用乳胶还是弹簧床垫？", "三千块能买到哪个牌子的床垫？",
                "轻眠的床垫能保修多久？",
            ),
        ),
        (
            "跃步", "跑鞋", "新手跑者", "跑步磨脚",
            (
                "刚开始跑步脚后跟总磨破怎么办？", "换厚袜子能减少跑鞋磨脚吗？",
                "柏油路跑步选软底还是硬底？", "新手跑鞋预算五百选啥牌子？",
                "跃步的跑鞋保修多久？",
            ),
        ),
    ],
)
@respx.mock
def test_offline_pipeline_for_three_industries(brand, industry, audience, pain, texts):
    mock_llm = MockLLM([_profile(brand, industry, audience, pain), _questions(texts)])
    respx.get(f"{SITE}robots.txt").respond(404)
    respx.get(SITE).respond(html=f"<title>{brand}</title><main>{industry}保修两年</main>")

    async def run():
        async with httpx.AsyncClient() as client:
            pages = await crawl_site(SITE, client=client)
        profile = await generate_brand_profile(
            mock_llm, site_url=SITE, industry=industry, products=[industry],
            aliases=[f"{brand}官方"], pages=pages,
        )
        questions = await generate_questions(
            mock_llm, profile=profile, industry=industry, competitors=["对照品牌"],
            per_stage=1, year=2026,
        )
        return profile, questions

    profile, questions = asyncio.run(run())

    assert profile.aliases[0] == f"{brand}官方"
    assert profile.facts[0].source_url == SITE
    assert [question.text for question in questions.questions] == list(texts)
    assert [question.stage for question in questions.questions] == STAGES
    assert sum(not question.branded for question in questions.questions) == 4

    (profile_prompt, profile_schema), (question_prompt, question_schema) = mock_llm.calls
    assert f"{industry}保修两年" in profile_prompt
    assert f'<page url="{SITE}" title="{brand}">' in profile_prompt
    assert json.loads(profile.model_dump_json())["brand"] == brand
    assert pain in question_prompt
    assert "对照品牌" in question_prompt
    assert "zh-CN" in question_prompt and "2026" in question_prompt
    assert "facts" in profile_schema["required"]
    assert "questions" in question_schema["required"]


def test_profile_rejects_a_fact_with_an_unknown_source():
    payload = _profile()
    payload["facts"][0]["source_url"] = "https://elsewhere.example/"
    with pytest.raises(ValueError, match="outside the crawl"):
        asyncio.run(generate_brand_profile(
            MockLLM([payload]), site_url=SITE, industry="净水器", products=[], aliases=[],
            pages=[CrawledPage(SITE, "首页", "保修两年")],
        ))


def _generate(llm):
    return asyncio.run(generate_questions(
        llm, profile=BrandProfile.model_validate(_profile()),
        industry="家用净水器", competitors=["碧水"], per_stage=1,
    ))


def test_questions_deduplicate_normalized_text_before_counting():
    payload = _questions(WATER)
    payload["questions"].append({
        **payload["questions"][0],
        "text": " 家里烧水壶都是水垢，怎么办? ",
    })
    llm = MockLLM([payload])
    assert len(_generate(llm).questions) == 5
    assert len(llm.calls) == 1


@pytest.mark.parametrize("hidden_brand", ["碧水", "清泉", "ＣＬＥＡＲ Spring"])
def test_questions_check_brand_names_independently_of_model_flags(hidden_brand):
    payload = _questions(WATER)
    replacement = payload["questions"][0].copy()
    payload["questions"][0]["text"] = f"{hidden_brand}值得买吗？"
    llm = MockLLM([payload, {"personas": [], "questions": [replacement]}])

    result = _generate(llm)
    assert {question.text for question in result.questions} == set(WATER)
    assert "questions[0]: branding does not match its text or stage" in llm.calls[1][0]


def test_questions_retry_only_missing_stages_and_keep_valid_rows():
    payload = _questions(WATER)
    original = [item.copy() for item in payload["questions"]]
    long_intent = "判断刚开始选购的消费者能否解决家里的日常饮水问题"
    payload["questions"][0]["intent"] = f"  {long_intent}  "
    payload["questions"][1]["text"] = f"{WATER[0][:-1]}?"
    payload["questions"][2]["branded"] = "false"
    payload["questions"][4]["persona_id"] = "missing"
    llm = MockLLM([
        payload,
        {"personas": [], "questions": [original[1], original[2], original[4]]},
    ])

    result = _generate(llm)

    assert len(llm.calls) == 2
    retry_prompt = llm.calls[1][0]
    assert '{"solution": 1, "compare": 1, "brand_check": 1}' in retry_prompt
    assert "questions[1]: duplicate question" in retry_prompt
    assert "questions[2]: branded:" in retry_prompt
    assert "questions[4]: unknown persona ID missing" in retry_prompt
    assert WATER[0] in retry_prompt and WATER[3] in retry_prompt
    assert {question.stage: question.text for question in result.questions} == dict(zip(STAGES, WATER))
    assert result.questions[0].intent == long_intent[:20]
    assert len(result.personas) == 1
    assert sum(not question.branded for question in result.questions) == 4


def test_questions_discard_surplus_branded_questions_without_retrying():
    payload = _questions(WATER)
    payload["questions"].append({
        **payload["questions"][-1],
        "text": "清泉的净水器用起来有什么缺点？",
    })
    llm = MockLLM([payload])
    assert [question.text for question in _generate(llm).questions] == list(WATER)
    assert len(llm.calls) == 1


@pytest.mark.parametrize(
    "field,value,feedback",
    [
        ("persona_id", "unknown", "unknown persona ID unknown"),
        ("branded", "false", "branded:"),
        ("stage", "awareness", "stage:"),
    ],
)
def test_questions_report_invalid_fields_and_retry_at_most_twice(field, value, feedback):
    payload = _questions(WATER)
    payload["questions"][0][field] = value
    incomplete = {"personas": [], "questions": payload["questions"][:1]}
    llm = MockLLM([payload, incomplete, incomplete])

    with pytest.raises(ValueError, match=r'after 3 attempts.*"discover": 1'):
        _generate(llm)

    assert len(llm.calls) == 3
    assert all(f"questions[0]: {feedback}" in prompt for prompt, _ in llm.calls[1:])


def test_questions_keep_progress_from_both_previous_attempts():
    payload = _questions(WATER)
    first_pass = {**payload, "questions": payload["questions"][:3]}
    second_pass = {"personas": [], "questions": payload["questions"][2:4]}
    third_pass = {"personas": [], "questions": payload["questions"][4:]}
    llm = MockLLM([first_pass, second_pass, third_pass])

    result = _generate(llm)

    assert [question.text for question in result.questions] == list(WATER)
    assert '{"choose_brand": 1, "brand_check": 1}' in llm.calls[1][0]
    assert '{"brand_check": 1}' in llm.calls[2][0]
    assert "questions[0]: duplicate question" in llm.calls[2][0]
