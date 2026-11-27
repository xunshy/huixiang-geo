import asyncio

import httpx
import pytest
import respx

from app.pipeline.crawl import crawl_site


def _crawl(url="https://example.com", **kwargs):
    async def run():
        async with httpx.AsyncClient(follow_redirects=True) as client:
            return await crawl_site(url, client=client, **kwargs)

    return asyncio.run(run())


def _html(body):
    return httpx.Response(200, html=f"<head><title>官网</title></head><body>{body}</body>")


@respx.mock
def test_crawl_obeys_robots_and_checks_redirect_targets():
    robots = respx.get("https://example.com/robots.txt").respond(
        text=(
            "User-agent: *\nDisallow: /\n"
            "User-agent: HuiXiangGEO\nDisallow: /products/*\n"
            "Allow: /products/public$\nDisallow: /pricing\n"
            "User-agent: huixianggeo\nDisallow: /about/team\n"
        )
    )
    respx.get("https://example.com/").mock(
        return_value=_html(
            '<nav><a href="/products/public">产品</a><a href="/products/public#top">重复</a>'
            '<a href="/products/public?draft=1">预览</a><a href="/about/team">团队</a>'
            '<a href="/services">服务</a><a href="https://other.example/about">站外</a></nav>'
            "<main>主页正文<script>ignore()</script></main><footer>页尾</footer>"
        )
    )
    respx.get("https://example.com/products/public").mock(return_value=_html("产品正文"))
    respx.get("https://example.com/services").respond(302, headers={"Location": "/pricing"})

    pages = _crawl()

    assert [page.url for page in pages] == [
        "https://example.com/",
        "https://example.com/products/public",
    ]
    assert pages[0].title == "官网"
    assert pages[0].text == "主页正文"
    assert pages[1].text == "产品正文"
    assert robots.call_count == 1
    assert robots.calls.last.request.headers["User-Agent"] == "HuiXiangGEO"


@respx.mock
def test_crawl_limits_key_pages_and_page_text():
    respx.get("https://example.com/robots.txt").respond(404)
    links = "".join(f'<a href="/products/{i}">产品</a>' for i in range(12))
    respx.get("https://example.com/").mock(return_value=_html(links))
    for index in range(10):
        respx.get(f"https://example.com/products/{index}").mock(return_value=_html("字" * 4100))

    pages = _crawl()

    assert len(pages) == 11
    assert all(page.text == "字" * 4000 for page in pages[1:])


@respx.mock
def test_redirect_to_www_checks_that_origins_robots_before_fetching_page():
    respx.get("http://example.com/robots.txt").respond(404)
    respx.get("http://example.com/").respond(301, headers={"Location": "https://www.example.com/"})
    respx.get("https://www.example.com/robots.txt").respond(
        text="User-agent: *\nDisallow: /"
    )

    assert _crawl("http://example.com/") == []


@pytest.mark.parametrize("status", [403, 429, 503])
@respx.mock
def test_robots_unavailable_blocks_page_requests(status):
    respx.get("https://example.com/robots.txt").respond(status)
    assert _crawl() == []


@respx.mock
def test_crawl_without_injected_client_skips_nonpublic_dns_results(monkeypatch):
    async def resolve(*args, **kwargs):
        return [(None, None, None, None, ("127.0.0.1", 443))]

    monkeypatch.setattr(asyncio.BaseEventLoop, "getaddrinfo", resolve)
    assert asyncio.run(crawl_site("https://example.com")) == []
    assert not respx.calls


@respx.mock
def test_crawl_pins_public_dns_results_and_keeps_original_host(monkeypatch):
    async def resolve(*args, **kwargs):
        return [(None, None, None, None, ("93.184.216.34", 443))]

    monkeypatch.setattr(asyncio.BaseEventLoop, "getaddrinfo", resolve)
    respx.get("https://93.184.216.34/robots.txt").respond(404)
    home = respx.get("https://93.184.216.34/").mock(return_value=_html("品牌官网"))

    pages = asyncio.run(crawl_site("https://example.com"))

    assert pages[0].url == "https://example.com/"
    assert home.calls.last.request.headers["Host"] == "example.com"
    assert home.calls.last.request.extensions["sni_hostname"] == "example.com"
