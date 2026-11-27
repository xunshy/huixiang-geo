from collections.abc import Collection
from decimal import Decimal
from math import ceil

from pydantic import BaseModel, ConfigDict, Field

from app.models import Project
from app.pipeline.answer_analysis import AnalysisContext, domain
from app.pipeline.brand_profile import BrandProfile, NonEmptyText
from app.pipeline.competitor_matching import Competitor
from app.pipeline.llm import JsonObject


class ProfileFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    business: str = Field(default="", max_length=40)
    selling_points: list[NonEmptyText] = Field(default_factory=list)
    audience: list[NonEmptyText] = Field(default_factory=list)
    scenarios: list[NonEmptyText] = Field(default_factory=list)
    facts: dict[NonEmptyText, NonEmptyText] = Field(default_factory=dict)


def _brand(project: Project) -> str:
    host = domain(project.site_url).removeprefix("www.")
    return next(iter(project.aliases), host.split(".")[0] or "品牌")


def profile_response(profile: JsonObject) -> ProfileFields:
    facts = profile.get("facts", {})
    if isinstance(facts, list):
        facts = {fact["key"]: fact["value"] for fact in facts}
    return ProfileFields(
        business=profile.get("business") or "", selling_points=profile.get("selling_points", []),
        audience=profile.get("audience", []), scenarios=profile.get("scenarios", []), facts=facts,
    )


def mock_profile(project: Project) -> JsonObject:
    return {
        "brand": _brand(project), "aliases": project.aliases, "business": None,
        "products": [
            {"name": name, "category": project.industry, "key_specs": {}} for name in project.products
        ],
        "selling_points": [], "audience": [], "pain_points": [], "scenarios": [],
        "price_range": None, "regions": [], "facts": [], "missing": [],
    }


def update_profile(project: Project, changes: ProfileFields) -> JsonObject:
    stored = {**mock_profile(project), **(project.profile or {})}
    patch = changes.model_dump(exclude_unset=True)
    if "facts" in patch:
        previous = stored["facts"]
        facts_by_key = {fact["key"]: fact for fact in previous} if isinstance(previous, list) else {}
        patch["facts"] = [
            facts_by_key[key]
            if key in facts_by_key and facts_by_key[key]["value"] == value
            else {"key": key, "value": value, "source_url": "manual"}
            for key, value in patch["facts"].items()
        ]
    merged = {**stored, **patch}
    _validated_profile(merged, edited_fields=patch.keys())
    return merged


def pipeline_profile(project: Project) -> BrandProfile:
    stored = {**mock_profile(project), **(project.profile or {})}
    return _validated_profile(stored)


def _validated_profile(
    stored: JsonObject, *, edited_fields: Collection[str] = (),
) -> BrandProfile:
    stored = stored.copy()
    response = profile_response(stored)
    if isinstance(stored["facts"], dict):
        stored["facts"] = [
            {"key": key, "value": value, "source_url": "manual"}
            for key, value in response.facts.items()
        ]
    stored["business"] = response.business or None
    # Previously saved manual edits may exceed the generation template limits.
    if "selling_points" not in edited_fields:
        stored["selling_points"] = [item[:25].rstrip() for item in response.selling_points]
    if "scenarios" not in edited_fields:
        stored["scenarios"] = [item[:20].rstrip() for item in response.scenarios]
    return BrandProfile.model_validate(stored)


def analysis_context(project: Project) -> AnalysisContext:
    profile = project.profile or {}
    return AnalysisContext(
        brand=profile.get("brand") or _brand(project),
        aliases=list(dict.fromkeys([*project.aliases, *profile.get("aliases", [])])),
        competitors=[
            Competitor.model_validate(item) if isinstance(item, dict) else item
            for item in project.competitors
        ],
        own_domain=domain(project.site_url),
        facts=profile_response(profile).facts,
    )


def mock_questions(profile: BrandProfile, count: int, ratio: float) -> JsonObject:
    # Deterministic development fixtures exercise the same validators as live data.
    br = Decimal(str(ratio))
    branded_count = min(count, ceil(4 * count * br / (1 - br)))
    stages = {
        "discover": "遇到麻烦时，要先检查什么",
        "solution": "有哪些办法可以试",
        "compare": "哪几种方案的长期花费差别大",
        "choose_brand": "买之前怎么缩小备选范围",
        "brand_check": f"{profile.brand}的产品有哪些需要先问清楚的地方",
    }
    questions = [
        {
            "text": f"【MockLLM】场景{i + 1}：{text}？", "stage": stage, "persona_id": "p1",
            "branded": stage == "brand_check", "intent": "开发测试样例", "constraint": None,
        }
        for stage, text in stages.items()
        for i in range(branded_count if stage == "brand_check" else count)
    ]
    return {
        "personas": [{"id": "p1", "name": "测试用户", "context": "开发测试场景"}],
        "questions": questions,
    }
