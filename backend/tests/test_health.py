import asyncio

from httpx import ASGITransport, AsyncClient

from app.main import app


def test_health_is_available_and_documented() -> None:
    async def check() -> None:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/api/health")
            assert response.status_code == 200
            assert response.json() == {"status": "ok"}
            assert (await client.get("/docs")).status_code == 200
            schema = (await client.get("/openapi.json")).json()
            assert "get" in schema["paths"]["/api/health"]

    asyncio.run(check())
