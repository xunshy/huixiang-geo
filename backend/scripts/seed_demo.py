"""Seed the configured database through the FastAPI routes with offline test data."""

import asyncio
import json
import os
import sys
from pathlib import Path
from unittest.mock import patch

import httpx

FIXTURES = Path(__file__).resolve().parents[1] / "tests" / "fixtures"
API_ROOT = "http://localhost:8000"
PLATFORMS = ("chatgpt", "perplexity", "deepseek")


def _read_fixture(path: Path) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    if data.get("test_data") is not True:
        raise ValueError(f"{path.name} must be marked as test data")
    return data


def _website_transport(site_url: str) -> httpx.MockTransport:
    home = httpx.URL(site_url)
    resources = {
        "/robots.txt": ("text/plain", "User-agent: GPTBot\nDisallow: /products/\n"),
        "/llms.txt": ("text/plain", "# 清泉净水器\n- [RO600 产品页](/products/ro600)\n"),
        "/": ("text/html", """<!doctype html><html lang="zh">
          <head><title>清泉净水器演示站</title><meta name="description" content="测试数据">
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"清泉"}</script>
          </head><body><main><h1>清泉净水器</h1>
          <p>为租房及家庭提供饮用水净化设备。此站为演示样例。</p>
          <a href="/products/ro600">RO600 产品</a></main></body></html>"""),
        "/products/ro600": ("text/html", """<!doctype html><html lang="zh">
          <head><title>清泉 RO600</title><meta name="description" content="RO600 演示参数">
          <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"清泉 RO600"}</script>
          </head><body><main><h1>清泉 RO600</h1><h2>净水参数</h2>
          <p>废水比为 2:1，换芯时无需移开机器。参数为测试数据。</p></main></body></html>"""),
    }

    def respond(request: httpx.Request) -> httpx.Response:
        if request.url.host != home.host:
            raise AssertionError(f"Unexpected demo website request: {request.url}")
        resource = resources.get(request.url.path)
        if resource is None:
            return httpx.Response(404)
        content_type, text = resource
        return httpx.Response(200, text=text, headers={"Content-Type": f"{content_type}; charset=utf-8"})

    return httpx.MockTransport(respond)


async def _request(client: httpx.AsyncClient, method: str, path: str, **kwargs) -> dict:
    response = await client.request(method, path, **kwargs)
    if not response.is_success:
        raise RuntimeError(f"{method} {path} returned {response.status_code}: {response.text}")
    return response.json()


async def seed() -> dict:
    if os.getenv("GEO_LIVE") == "1":
        raise RuntimeError("Demo seeding requires GEO_LIVE to be unset or disabled.")

    from app.api import plans, projects
    from app.api.dependencies import get_llm_factory, get_provider_factory
    from app.main import app
    from app.pipeline.answer_analysis import mock_analysis
    from app.pipeline.crawl import crawl_site
    from app.pipeline.llm import MockLLM
    from app.pipeline.site_audit import audit_site
    from app.providers import BaseProvider, MockProvider

    site = _read_fixture(FIXTURES / "demo_qingquan_site.json")
    project_data = site["project"]
    fixtures = {
        path.name: _read_fixture(path)
        for path in sorted(FIXTURES.glob("demo_qingquan_[0-9][0-9]_*.json"))
    }
    question_set = {
        "personas": [{"id": "p1", "name": "租房上班族", "context": "租房，预算有限，日常喝水做饭"}],
        "questions": [
            {
                "text": item["question"], "stage": item["stage"], "persona_id": "p1",
                "branded": item["stage"] == "brand_check", "intent": item["intent"],
                "constraint": item.get("constraint"),
            }
            for item in fixtures.values()
        ],
    }
    analyses = {
        (platform, answer["text"]): {**mock_analysis(), **answer.get("analysis", {}), "summary": "清泉演示测试数据"}
        for item in fixtures.values() for platform, answer in item["platforms"].items()
    }

    class DemoProvider(BaseProvider):
        def __init__(self, platform: str) -> None:
            self.platform = platform
            self.replays = {
                item["question"]: MockProvider(platform, fixture_name=name)
                for name, item in fixtures.items()
            }

        async def ask(self, question: str):
            return await self.replays[question].ask(question)

    class DemoLLM(MockLLM):
        async def complete_json(self, prompt: str, schema: dict) -> dict:
            if schema.get("title") == "BrandProfile":
                return site["profile"]
            if schema.get("title") == "QuestionSet":
                return question_set
            if schema.get("title") == "_Analysis":
                platform = prompt.partition("- 平台：")[2].partition("\n")[0]
                answer = prompt.partition("\n<answer>\n")[2].partition("\n</answer>")[0]
                return analyses[platform, answer]
            return await super().complete_json(prompt, schema)

    async with (
        httpx.AsyncClient(transport=_website_transport(project_data["site_url"])) as website,
        httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=API_ROOT) as api,
    ):
        async def demo_crawl(url):
            return await crawl_site(url, client=website)

        async def demo_audit(url, citations):
            return await audit_site(url, citations, client=website)

        overrides = {
            get_provider_factory: lambda: DemoProvider,
            get_llm_factory: lambda: lambda fallback: DemoLLM(fallback=fallback),
        }
        with (
            patch.dict(app.dependency_overrides, overrides),
            patch.object(projects, "crawl_site", demo_crawl),
            patch.object(plans, "audit_site", demo_audit),
        ):
            async with app.router.lifespan_context(app):
                project = await _request(api, "POST", "/api/projects", json=project_data)
                project_path = f"/api/projects/{project['id']}"
                await _request(api, "POST", f"{project_path}/profile")
                await _request(api, "POST", f"{project_path}/questions:generate", json={"per_stage": 1})
                run = await _request(api, "POST", f"{project_path}/runs", json={
                    "platforms": list(PLATFORMS), "samples": 1,
                })
                run_path = f"/api/runs/{run['id']}"
                async with asyncio.timeout(30):
                    while True:
                        status = await _request(api, "GET", run_path)
                        if status["status"] in {"done", "failed"}:
                            break
                        await asyncio.sleep(0.05)
                if status["status"] != "done" or status["errors"]:
                    raise RuntimeError(f"Demo detection failed: {status['errors']}")

                report = await _request(api, "GET", f"{run_path}/report")
                await _request(api, "POST", f"{run_path}/plan")

    return {
        "test_data": True,
        "project_id": project["id"],
        "run_id": run["id"],
        "answers": report["meta"]["answers"],
        "urls": {
            "docs": f"{API_ROOT}/docs",
            "health": f"{API_ROOT}/api/health",
            "project_create": f"{API_ROOT}/api/projects",
            "profile": f"{API_ROOT}{project_path}/profile",
            "questions_generate": f"{API_ROOT}{project_path}/questions:generate",
            "questions": f"{API_ROOT}{project_path}/questions",
            "run_create": f"{API_ROOT}{project_path}/runs",
            "run_status": f"{API_ROOT}{run_path}",
            "answers": f"{API_ROOT}{run_path}/answers",
            "report": f"{API_ROOT}{run_path}/report",
            "plan": f"{API_ROOT}{run_path}/plan",
        },
    }


def main() -> int:
    try:
        result = asyncio.run(seed())
    except (RuntimeError, TimeoutError, ValueError) as exc:
        print(f"Demo seeding failed: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
