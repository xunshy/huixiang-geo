import asyncio

import httpx
import respx

from app.pipeline.site_audit import audit_site, cited_site_pages

SITE = "https://example.com/"


def _audit(cited=None):
    async def run():
        async with httpx.AsyncClient() as client:
            return await audit_site(SITE, cited or [], client=client)

    return asyncio.run(run())


@respx.mock
def test_site_audit_checks_cited_pages_and_ai_agents_without_crawling_disallowed_urls():
    robots = respx.get(f"{SITE}robots.txt").respond(text=(
        "User-agent: *\nDisallow: /private\n"
        "User-agent: GPTBot\nDisallow: /\nAllow: /guide$\n"
        "User-agent: PerplexityBot\nAllow: /\n"
        "User-agent: ClaudeBot\nDisallow: /guide\n"
        "User-agent: Google-Extended\nDisallow: /\n"
    ))
    respx.get(SITE).respond(html=(
        '<title>官网</title><meta name="description" content="产品介绍">'
        '<script type="application/ld+json">{"@graph":[{"@type":"Organization"}]}</script>'
        '<main><h1>官网</h1><a href="/faq">常见问题</a><a href="/private">产品</a></main>'
    ))
    respx.get(f"{SITE}guide").respond(html=(
        '<main itemscope itemtype="https://schema.org/Product"><h1>指南</h1><h3>选购</h3></main>'
    ))
    respx.get(f"{SITE}faq").respond(html=(
        '<script type="application/ld+json">{"@type":"FAQPage"}</script>'
        '<script type="application/ld+json">{</script><p>常见问题</p>'
    ))
    respx.get(f"{SITE}llms.txt").respond(404)
    cited = cited_site_pages(SITE, [
        [f"{SITE}guide", f"{SITE}guide", "https://unrelated.example/page"],
        [f"{SITE}guide", f"{SITE}private"],
    ])

    audit = _audit(cited)

    assert [page.url for page in audit.pages] == [SITE, f"{SITE}guide", f"{SITE}faq"]
    assert [page.schema_types for page in audit.pages] == [["Organization"], ["Product"], ["FAQPage"]]
    assert "heading_level_skip" in audit.pages[1].structure_issues
    assert "invalid_json_ld" in audit.pages[2].structure_issues
    assert [entry.answers for entry in audit.cited_pages] == [2, 1]
    assert audit.robots_txt == "present"
    assert audit.robots["GPTBot"].status == "partial"
    assert audit.robots["GPTBot"].allowed_urls == [f"{SITE}guide"]
    assert audit.robots["PerplexityBot"].status == "allowed"
    assert audit.robots["ClaudeBot"].blocked_urls == [f"{SITE}guide"]
    assert audit.robots["Google-Extended"].status == "blocked"
    assert audit.llms_txt == "missing"
    assert "llms:missing" in audit.findings()
    assert "robots:GPTBot" in audit.findings()
    assert not any(key.startswith("schema:") for key in audit.findings())
    assert robots.call_count == 1


@respx.mock
def test_audit_keeps_unreachable_robots_distinct_from_blocked():
    respx.get(f"{SITE}robots.txt").respond(503)

    audit = _audit()

    assert audit.robots_txt == "unavailable"
    assert audit.robots["GPTBot"].status == "unknown"
    assert audit.llms_txt == "unavailable"
    assert audit.pages == []
    assert audit.findings() == {}


@respx.mock
def test_audit_accepts_text_llms_file_and_missing_robots():
    respx.get(f"{SITE}robots.txt").respond(404)
    respx.get(SITE).respond(html="<title>首页</title><h1>首页</h1>")
    respx.get(f"{SITE}llms.txt").respond(text="# 产品索引")
    audit = _audit()
    assert audit.robots_txt == "missing"
    assert audit.robots["ClaudeBot"].status == "allowed"
    assert audit.llms_txt == "present"
    assert "schema:Product:missing" in audit.findings()
