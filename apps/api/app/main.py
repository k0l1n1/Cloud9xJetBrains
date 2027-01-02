import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.analytics import analyze, library, revision
from app.coach import router as coach_router
from app.management import router as management_router
from app.maps import coefficients
from app.models import Filters
from app.preparation import router as preparation_router
from app.routes import router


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


app = FastAPI(title="STRATOS", version="4.1.0", lifespan=lifespan)
api = APIRouter(prefix="/api/v1")


@api.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@api.get("/ready")
def ready() -> dict[str, bool]:
    return {"ready": bool(library(revision()).games)}


app.add_middleware(GZipMiddleware, minimum_size=8192, compresslevel=2)
app.include_router(management_router)
app.include_router(preparation_router)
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
