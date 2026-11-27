import asyncio
import re
import socket
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from functools import cached_property
from ipaddress import ip_address
from itertools import chain
from typing import Literal
from urllib.parse import quote, unquote

import httpx
from bs4 import BeautifulSoup

_BOT = "HuiXiangGEO"
_TIMEOUT = 10.0
_MAX_REDIRECTS = 5
_ROBOTS_LIMIT = 512_000
_HTML_LIMIT = 2_000_000
_UNRESERVED = frozenset("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
_KEY_PAGE = re.compile(
    r"products?|services?|solutions?|about|pricing|plans|faq|support|contact|cases?|features?"
    r"|产品|服务|方案|关于|价格|套餐|常见问题|支持|联系|案例",
    re.IGNORECASE,
)
_SKIP_FILE = re.compile(r"\.(?:pdf|zip|exe|css|js|jpe?g|png|svg|webp|mp[34])$", re.I)


@dataclass(frozen=True)
class CrawledPage:
    url: str
    title: str
    text: str


def _robots_path(path: str) -> str:
    path = quote(path, safe=":/?[]@!$&'()*+,;=%")

    def normalize_escape(match: re.Match[str]) -> str:
        char = chr(int(match[0][1:], 16))
        return char if char in _UNRESERVED else match[0].upper()

    return re.sub(r"%[0-9a-fA-F]{2}", normalize_escape, path)


@dataclass(frozen=True)
class _Rule:
    parts: tuple[str, ...]
    anchored: bool
    length: int
    allow: bool

    def matches(self, path: str) -> bool:
        first, *rest = self.parts
        if not path.startswith(first):
            return False
        if not rest:
            return not self.anchored or path == first
        start = len(first)
        end = len(path)
        if self.anchored:
            last = rest.pop()
            if not path.endswith(last):
                return False
            end -= len(last)
        for part in rest:
            index = path.find(part, start, end)
            if index == -1:
                return False
            start = index + len(part)
        return start <= end


@dataclass(frozen=True)
class _Robots:
    rules: tuple[_Rule, ...] = ()
    available: bool = True

    @classmethod
    def parse(cls, text: str, agent: str = _BOT) -> "_Robots":
        groups: dict[str, list[_Rule]] = {}
        agents: list[str] = []
        has_rules = False
        for line in text.splitlines():
            field, _, value = line.split("#", 1)[0].partition(":")
            field, value = field.strip().lower(), value.strip()
            if field == "user-agent" and value:
                if has_rules:
                    agents = []
                    has_rules = False
                product_token = value.lower()
                groups.setdefault(product_token, [])
                agents.append(product_token)
            if field not in {"allow", "disallow"} or not agents:
                continue
            has_rules = True
            if not value.startswith("/"):
                continue
            path = _robots_path(value.removesuffix("$"))
            parts = tuple(re.split(r"\*+", path))
            length = len(re.sub(r"%[0-9A-F]{2}", "x", "".join(parts)))
            rule = _Rule(parts, value.endswith("$"), length, field == "allow")
            for product_token in agents:
                groups[product_token].append(rule)
        return cls(tuple(groups.get(agent.lower(), groups.get("*", []))))

    def allows(self, url: httpx.URL) -> bool:
        if not self.available:
            return False
        path = _robots_path(url.raw_path.decode("ascii"))
        matches = ((rule.length, rule.allow) for rule in self.rules if rule.matches(path))
        return max(matches, default=(0, True))[1]


ResourceStatus = Literal["present", "missing", "unavailable"]


@dataclass(frozen=True)
class _RobotsFile:
    status: ResourceStatus
    text: str = ""

    def rules_for(self, user_agent: str = _BOT) -> _Robots:
        if self.status == "unavailable":
            return _Robots(available=False)
        return _Robots.parse(self.text, user_agent)

    @cached_property
    def crawler_rules(self) -> _Robots:
        return self.rules_for()


def _site_url(url: httpx.URL) -> httpx.URL:
    if (
        url.scheme not in {"http", "https"}
        or not url.host
        or url.userinfo
        or url.port is not None
    ):
        raise ValueError("Expected an HTTP(S) website URL without credentials or a custom port")
    return url.copy_with(raw_path=url.raw_path, fragment=None)


def _site_host(url: httpx.URL) -> str:
    return url.raw_host.decode("ascii").lower().rstrip(".").removeprefix("www.")


class _Crawler:
    def __init__(self, client: httpx.AsyncClient, home: httpx.URL, *, resolve_public: bool) -> None:
        self.client = client
        self.site = _site_host(home)
        self.resolve_public = resolve_public
        self.robots: dict[httpx.URL, _RobotsFile] = {}
        self.addresses: dict[tuple[str, int], list[str]] = {}

    async def _request(self, url: httpx.URL, limit: int) -> tuple[httpx.Response, bytes]:
        host = url.raw_host.decode("ascii")
        port = 443 if url.scheme == "https" else 80
        addresses = [host]
        if self.resolve_public:
            key = (host, port)
            if key not in self.addresses:
                records = await asyncio.wait_for(
                    asyncio.get_running_loop().getaddrinfo(host, port, type=socket.SOCK_STREAM),
                    _TIMEOUT,
                )
                candidates = dict.fromkeys(record[4][0] for record in records)
                self.addresses[key] = [
                    address for address in candidates if ip_address(address).is_global
                    and not ip_address(address).is_multicast
                ]
            addresses = self.addresses[key]

        # Connect to the checked address while preserving virtual hosting and TLS verification.
        for address in addresses:
            try:
                async with self.client.stream(
                    "GET",
                    url.copy_with(host=address) if self.resolve_public else url,
                    headers={
                        "Host": url.netloc.decode("ascii"),
                        "User-Agent": _BOT,
                        "Accept-Encoding": "identity",
                    },
                    extensions={"sni_hostname": host},
                    follow_redirects=False,
                    timeout=_TIMEOUT,
                ) as response:
                    if not response.is_success:
                        return response, b""
                    body = bytearray()
                    async for chunk in response.aiter_bytes(chunk_size=16_384):
                        body.extend(chunk)
                        if len(body) > limit:
                            raise ValueError("Crawl response exceeds the size limit")
                    return response, bytes(body)
            except (httpx.ConnectError, httpx.ConnectTimeout):
                if not self.resolve_public:
                    raise
        raise ValueError("Website has no reachable public address")

    async def _fetch(
        self, url: httpx.URL, *, robots: bool = False
    ) -> tuple[httpx.URL, httpx.Response, bytes] | None:
        for _ in range(_MAX_REDIRECTS + 1):
            if not robots and not (await self._rules(url)).allows(url):
                return None
            response, body = await self._request(url, _ROBOTS_LIMIT if robots else _HTML_LIMIT)
            if not response.has_redirect_location:
                return url, response, body
            destination = _site_url(url.join(response.headers["location"]))
            if _site_host(destination) != self.site or (
                url.scheme == "https" and destination.scheme != "https"
            ):
                return None
            url = destination
        return None

    async def _rules(self, url: httpx.URL) -> _Robots:
        return (await self.robots_file(url)).crawler_rules

    async def resource(
        self, url: httpx.URL, *, robots: bool = False,
    ) -> tuple[httpx.URL, httpx.Response, bytes] | None:
        try:
            return await self._fetch(url, robots=robots)
        except (httpx.HTTPError, httpx.InvalidURL, OSError, ValueError):
            return None

    async def robots_file(self, url: httpx.URL) -> _RobotsFile:
        robots_url = url.copy_with(path="/robots.txt", query=None)
        if robots_url not in self.robots:
            document = _RobotsFile("unavailable")
            fetched = await self.resource(robots_url, robots=True)
            if fetched is not None:
                _, response, body = fetched
                if response.status_code in {404, 410}:
                    document = _RobotsFile("missing")
                elif response.is_success:
                    document = _RobotsFile("present", body.decode("utf-8-sig", errors="replace"))
            self.robots[robots_url] = document
        return self.robots[robots_url]

    async def page(self, url: httpx.URL) -> tuple[httpx.URL, BeautifulSoup] | None:
        result = await self.resource(url)
        if result is None:
            return None
        final_url, response, body = result
        media_type = response.headers.get("content-type", "").partition(";")[0].strip().lower()
        if not response.is_success or media_type not in {"", "text/html", "application/xhtml+xml"}:
            return None

        soup = BeautifulSoup(body, "html.parser", from_encoding=response.charset_encoding)
        return final_url, soup

    async def pages(
        self, home: httpx.URL, max_key_pages: int, preferred_urls: tuple[str, ...] = (),
    ) -> AsyncIterator[tuple[httpx.URL, BeautifulSoup]]:
        original = await self.page(home)
        if original is None:
            return
        final_home, soup = original
        seen = {home, final_home}
        links = (
            (anchor["href"], anchor.get_text(" ", strip=True))
            for anchor in soup.find_all("a", href=True)
        )
        candidates = []
        for href, label in chain(((url, None) for url in preferred_urls), links):
            if len(candidates) >= max_key_pages:
                break
            try:
                url = _site_url(final_home.join(href))
            except (httpx.InvalidURL, ValueError):
                continue
            if url in seen or _site_host(url) != self.site or _SKIP_FILE.search(url.path):
                continue
            if final_home.scheme == "https" and url.scheme != "https":
                continue
            if label is None or _KEY_PAGE.search(unquote(url.path)) or _KEY_PAGE.search(label):
                seen.add(url)
                if (await self._rules(url)).allows(url):
                    candidates.append(url)

        yield final_home, soup
        returned = {final_home}
        for url in candidates:
            result = await self.page(url)
            if result is not None and result[0] not in returned:
                returned.add(result[0])
                yield result


def _extract_page(url: httpx.URL, soup: BeautifulSoup) -> CrawledPage:
    title = soup.title.get_text(" ", strip=True) if soup.title else ""
    for node in soup.select("head, nav, footer, script, style, noscript, template"):
        node.extract()
    content = soup.find("main") or soup.body or soup
    return CrawledPage(str(url), title, content.get_text(" ", strip=True)[:4000])


@asynccontextmanager
async def site_crawler(
    site_url: str,
    *,
    client: httpx.AsyncClient | None = None,
) -> AsyncIterator[tuple[_Crawler, httpx.URL]]:
    try:
        home = _site_url(httpx.URL(site_url))
    except httpx.InvalidURL as exc:
        raise ValueError("Invalid website URL") from exc

    if client is not None:
        yield _Crawler(client, home, resolve_public=False), home
        return
    # Disable pooling across DNS-pinned hosts that may share the same address.
    limits = httpx.Limits(max_keepalive_connections=0)
    async with httpx.AsyncClient(trust_env=False, limits=limits) as owned_client:
        yield _Crawler(owned_client, home, resolve_public=True), home


async def crawl_site(
    site_url: str,
    *,
    max_key_pages: int = 10,
    client: httpx.AsyncClient | None = None,
) -> list[CrawledPage]:
    """Fetch the home page and up to ten linked key pages permitted by robots.txt."""
    if type(max_key_pages) is not int or not 0 <= max_key_pages <= 10:
        raise ValueError("max_key_pages must be an integer between 0 and 10")
    async with site_crawler(site_url, client=client) as (crawler, home):
        return [_extract_page(url, soup) async for url, soup in crawler.pages(home, max_key_pages)]
