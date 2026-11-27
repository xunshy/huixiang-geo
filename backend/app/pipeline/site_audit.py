import json
from collections import Counter
from dataclasses import dataclass
from typing import Literal

import httpx
from bs4 import BeautifulSoup

from .answer_analysis import domain, site_is_cited
from .crawl import ResourceStatus, _site_host, _site_url, site_crawler

_AGENTS = ("GPTBot", "OAI-SearchBot", "PerplexityBot", "ClaudeBot", "Claude-SearchBot", "Google-Extended")
_SCHEMA_TYPES = ("FAQPage", "Product", "Organization")
_STRUCTURE_ISSUES = {
    "missing_title": "缺少页面标题",
    "missing_h1": "缺少一级标题",
    "multiple_h1": "存在多个一级标题",
    "heading_level_skip": "正文标题层级跳跃",
    "missing_description": "缺少页面描述",
    "invalid_json_ld": "存在无法解析的 JSON-LD",
}


@dataclass(frozen=True)
class CitedPage:
    url: str
    answers: int


@dataclass(frozen=True)
class PageAudit:
    url: str
    schema_types: list[str]
    structure_issues: list[str]


@dataclass(frozen=True)
class RobotAccess:
    blocked_urls: list[str]
    allowed_urls: list[str]
    unknown_urls: list[str]

    @property
    def status(self) -> Literal["blocked", "partial", "allowed", "unknown"]:
        if self.blocked_urls:
            return "partial" if self.allowed_urls or self.unknown_urls else "blocked"
        return "unknown" if self.unknown_urls else "allowed"


@dataclass(frozen=True)
class SiteAudit:
    robots_txt: ResourceStatus
    robots: dict[str, RobotAccess]
    llms_txt: ResourceStatus
    llms_url: str
    cited_pages: list[CitedPage]
    pages: list[PageAudit]

    def findings(self) -> dict[str, str]:
        evidence = {
            f"robots:{agent}": f"robots.txt 禁止 {agent} 访问 {', '.join(access.blocked_urls)}"
            for agent, access in self.robots.items() if access.blocked_urls
        }
        if self.llms_txt == "missing":
            evidence["llms:missing"] = f"{self.llms_url} 返回文件不存在"
        for index, page in enumerate(self.pages, 1):
            for issue in page.structure_issues:
                evidence[f"page:{index}:{issue}"] = f"{page.url} {_STRUCTURE_ISSUES[issue]}"
        if self.pages:
            observed = {kind for page in self.pages for kind in page.schema_types}
            for schema in _SCHEMA_TYPES:
                if schema not in observed:
                    evidence[f"schema:{schema}:missing"] = f"已检查的 {len(self.pages)} 个页面未发现 {schema} Schema"
        return evidence


def cited_site_pages(site_url: str, answer_citations: list[list[str]]) -> list[CitedPage]:
    own_domain = domain(site_url)
    counts = Counter(
        url for citations in answer_citations for url in set(citations)
        if site_is_cited({domain(url)}, own_domain)
    )
    return [
        CitedPage(url, count)
        for url, count in sorted(counts.items(), key=lambda pair: (-pair[1], pair[0]))
    ]


def _schema_type(value: str) -> str:
    return value.rstrip("/").rsplit("/", 1)[-1].removeprefix("schema:")


def _page_audit(url: httpx.URL, soup: BeautifulSoup) -> PageAudit:
    structures = []
    found = {
        _schema_type(item)
        for tag in soup.select("[itemtype], [typeof]")
        for item in (tag.get("itemtype", "") + " " + tag.get("typeof", "")).split()
        if item.startswith(("https://schema.org/", "http://schema.org/", "schema:"))
    }
    invalid_json = False
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            items = [json.loads(script.string or "")]
        except (ValueError, RecursionError):
            invalid_json = True
            continue
        while items:
            node = items.pop()
            if isinstance(node, dict):
                kinds = node.get("@type", [])
                if isinstance(kinds, str):
                    kinds = [kinds]
                if isinstance(kinds, list):
                    found.update(_schema_type(kind) for kind in kinds if isinstance(kind, str))
                items.extend(node.values())
            elif isinstance(node, list):
                items.extend(node)
    title = soup.find("title")
    if title is None or not title.get_text(strip=True):
        structures.append("missing_title")
    h1_count = len([tag for tag in soup.find_all("h1") if tag.get_text(strip=True)])
    if h1_count != 1:
        structures.append("missing_h1" if h1_count == 0 else "multiple_h1")
    content = soup.find("main") or soup.body or soup
    levels = [int(tag.name[1]) for tag in content.find_all(["h1", "h2", "h3", "h4", "h5", "h6"])]
    if any(level > previous + 1 for previous, level in zip(levels, levels[1:])):
        structures.append("heading_level_skip")
    description = soup.find("meta", attrs={"name": lambda name: name and name.lower() == "description"})
    if description is None or not description.get("content", "").strip():
        structures.append("missing_description")
    if invalid_json:
        structures.append("invalid_json_ld")
    return PageAudit(str(url), [kind for kind in _SCHEMA_TYPES if kind in found], structures)


async def audit_site(
    site_url: str, cited_pages: list[CitedPage], *, client: httpx.AsyncClient | None = None,
) -> SiteAudit:
    async with site_crawler(site_url, client=client) as (crawler, home):
        pages = [
            _page_audit(url, soup) async for url, soup in crawler.pages(
                home, 10, tuple(page.url for page in cited_pages),
            )
        ]
        homepage = httpx.URL(pages[0].url) if pages else home
        checked = {homepage, *(httpx.URL(page.url) for page in pages)}
        for page in cited_pages[:10]:
            try:
                url = _site_url(httpx.URL(page.url))
            except (httpx.InvalidURL, ValueError):
                continue
            if _site_host(url) == _site_host(homepage) and url.scheme == homepage.scheme:
                checked.add(url)
        robots_files = [(url, await crawler.robots_file(url)) for url in sorted(checked, key=str)]
        documents = {file for _, file in robots_files}
        robots = {}
        for agent in _AGENTS:
            access = RobotAccess([], [], [])
            policies = {file: file.rules_for(agent) for file in documents}
            for url, file in robots_files:
                if file.status == "unavailable":
                    access.unknown_urls.append(str(url))
                elif policies[file].allows(url):
                    access.allowed_urls.append(str(url))
                else:
                    access.blocked_urls.append(str(url))
            robots[agent] = access
        llms_url = homepage.copy_with(path="/llms.txt", query=None)
        resource = await crawler.resource(llms_url)
        llms_status: ResourceStatus = "unavailable"
        if resource is not None:
            llms_url, response, body = resource
            if response.status_code in {404, 410}:
                llms_status = "missing"
            elif response.is_success and body.strip() and "html" not in response.headers.get("content-type", "").lower():
                llms_status = "present"
        robots_status = (await crawler.robots_file(homepage)).status
        return SiteAudit(robots_status, robots, llms_status, str(llms_url), cited_pages, pages)
