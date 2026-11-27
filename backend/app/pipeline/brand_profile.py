from collections.abc import Sequence
from typing import Annotated

from pydantic import BaseModel, ConfigDict, StringConstraints

from .crawl import CrawledPage
from .llm import LLM, render_prompt

NonEmptyText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class _OutputModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class ProfileProduct(_OutputModel):
    name: NonEmptyText
    category: NonEmptyText | None
    key_specs: dict[NonEmptyText, NonEmptyText]


class ProfileFact(_OutputModel):
    key: NonEmptyText
    value: NonEmptyText
    source_url: NonEmptyText


class BrandProfile(_OutputModel):
    brand: NonEmptyText
    aliases: list[NonEmptyText]
    business: Annotated[NonEmptyText, StringConstraints(max_length=40)] | None
    products: list[ProfileProduct]
    selling_points: list[Annotated[NonEmptyText, StringConstraints(max_length=25)]]
    audience: list[NonEmptyText]
    pain_points: list[NonEmptyText]
    scenarios: list[Annotated[NonEmptyText, StringConstraints(max_length=20)]]
    price_range: NonEmptyText | None
    regions: list[NonEmptyText]
    facts: list[ProfileFact]
    missing: list[NonEmptyText]


async def generate_brand_profile(
    llm: LLM,
    *,
    site_url: str,
    industry: str,
    products: Sequence[str],
    aliases: Sequence[str],
    pages: Sequence[CrawledPage],
) -> BrandProfile:
    if not pages:
        raise ValueError("Brand profile requires at least one crawled page")

    submitted_aliases = [alias.strip() for alias in aliases if alias.strip()]
    prompt = render_prompt(
        "brand_profile.md",
        site_url=site_url,
        industry=industry,
        products="、".join(products),
        aliases="、".join(submitted_aliases),
        pages=pages,
    )
    profile = BrandProfile.model_validate(
        await llm.complete_json(prompt, BrandProfile.model_json_schema())
    )
    source_urls = {page.url for page in pages}
    if any(fact.source_url not in source_urls for fact in profile.facts):
        raise ValueError("Brand profile fact cites a page outside the crawl")

    profile.aliases = list(dict.fromkeys([*submitted_aliases, *profile.aliases]))
    return profile
