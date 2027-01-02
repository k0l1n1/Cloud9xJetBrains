import asyncio
import logging
import os
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request, Response
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.analyst import router as analyst_router
from app.analytics import analyze, library, revision
from app.coach import router as coach_router
from app.config import STATE
from app.management import router as management_router
from app.maps import coefficients
from app.models import Filters
from app.preparation import router as preparation_router
from app.reality import router as reality_router
from app.routes import router
from app.similar import router as similar_router
from app.tactics import router as tactics_router


def warm_home() -> None:
    names = {i: n for g in library(revision()).games for i, n in g.teams.items()}
    for name in {g.map for g in library(revision()).games}:
        if not coefficients(name):
            logging.warning("No reference calibration for %s", name)
    if names:
        home = next(
            (i for i, n in names.items() if n == "Cloud9"),
            min(names, key=lambda i: (len(i), i)),
        )
        analyze(Filters.model_validate({"team": home}))


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    try:
        await asyncio.to_thread(warm_home)
    except Exception as exc:
        logging.error('{"event":"warmup_failed","error":"%s"}', type(exc).__name__)
    yield


app = FastAPI(title="STRATOS", version="6.1.0", lifespan=lifespan)
api = APIRouter(prefix="/api/v1")


@api.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@api.get("/ready")
def ready() -> dict[str, bool]:
    return {
        "ready": bool(library(revision()).games),
        "sample": (STATE / "SAMPLE").is_file(),
    }


# Questions that change nothing. Everything else is refused in read-only mode.
READS = {
    "/api/v1" + p
    for p in (
        "/preparation",
        "/preparation/peers",
        "/preparation/scout",
        "/preparation/ask",
        "/preparation/check",
        "/similar",
        "/assistant/query",
    )
}


@app.middleware("http")
async def guard(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    """Refuse unknown host names, so another website cannot reach private local data."""
    allowed = {"localhost", "127.0.0.1", "api", "testserver"}
    allowed |= {h for h in os.getenv("STRATOS_HOSTS", "").split(",") if h}
    for key in ("host", "x-forwarded-host"):
        name = request.headers.get(key)
        if name and name.split(",")[0].strip().split(":")[0] not in allowed:
            return JSONResponse(status_code=400, content={"detail": "Unknown host."})
    if (
        os.getenv("STRATOS_READ_ONLY") == "1"
        and request.method not in ("GET", "HEAD", "OPTIONS")
        and request.url.path not in READS
    ):
        return JSONResponse(
            status_code=403, content={"detail": "This demonstration is read-only."}
        )
    return await call_next(request)


app.add_middleware(GZipMiddleware, minimum_size=8192, compresslevel=2)
app.include_router(management_router)
app.include_router(preparation_router)
app.include_router(tactics_router)
app.include_router(reality_router)
app.include_router(similar_router)
app.include_router(analyst_router)
app.include_router(api)
app.include_router(router)
app.include_router(coach_router)


@app.exception_handler(LookupError)
async def missing(request: Request, exc: LookupError) -> JSONResponse:
    return JSONResponse(
        status_code=404, content={"detail": "The selected record is unavailable."}
    )


@app.exception_handler(Exception)
async def failure(request: Request, exc: Exception) -> JSONResponse:
    logging.error('{"event":"request_failed","error":"%s"}', type(exc).__name__)
    return JSONResponse(
        status_code=500,
        content={"detail": "Request failed. Verify the local import and retry."},
    )
