import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from app.api import projects, runs


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        yield
    finally:
        tasks = tuple(app.state.run_tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)


app = FastAPI(title="回响 GEO API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://localhost:(?:30[0-9]{2}|3100)",
    allow_methods=["*"],
    allow_headers=["*"],
)
app.state.run_tasks = set()
app.include_router(projects.router, prefix="/api")
app.include_router(runs.router, prefix="/api")
app.include_router(__import__("app.api.bookings", fromlist=["router"]).router, prefix="/api")


@app.exception_handler(HTTPException)
async def handle_http_error(_request: Request, exc: HTTPException) -> JSONResponse:
    error = exc.detail if isinstance(exc.detail, dict) else {
        "code": "http_error", "message": str(exc.detail),
    }
    return JSONResponse({"error": error}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def handle_validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = [".".join(map(str, error["loc"])) + " " + error["msg"] for error in exc.errors()]
    return JSONResponse(
        {"error": {"code": "invalid_request", "message": "；".join(errors)}}, status_code=422,
    )


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
