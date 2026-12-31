import asyncio
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.analytics import analyze, library, replay, revision
from app.models import Analysis, Catalog, Coverage, Filters, Game, Replay

router = APIRouter(prefix="/api/v1")


@router.get("/catalog")
def catalog() -> Catalog:
    return library(revision())


@router.get("/data/status")
@router.get("/data/coverage")
def status() -> Coverage:
    return catalog().coverage


@router.get("/games")
def games(
    offset: int = Query(0, ge=0), limit: int = Query(50, ge=1, le=200)
) -> list[Game]:
    return catalog().games[offset : offset + limit]


@router.get("/teams")
def teams() -> dict[str, str]:
    return {i: name for g in reversed(catalog().games) for i, name in g.teams.items()}


@router.get("/dashboard/overview")
def overview(filters: Annotated[Filters, Query()]) -> Analysis:
    if filters.team not in teams():
        raise HTTPException(404, "Choose an imported team")
    return analyze(filters)


@router.get("/evidence/{rid}")
def evidence(rid: str) -> Replay:
    return replay(rid)


@router.get("/replay/{game_id}")
def playback(game_id: str, number: int = Query(1, ge=1, le=200)) -> Replay:
    return replay(f"{game_id}.{number}")


@router.websocket("/replay/{game_id}/stream")
async def stream(
    ws: WebSocket,
    game_id: str,
    number: int = Query(1, ge=1, le=200),
    offset: int = Query(0, ge=0),
    speed: float = Query(1, ge=0.5, le=10),
) -> None:
    await ws.accept()
    try:
        data = await asyncio.to_thread(replay, f"{game_id}.{number}")
        prev = None
        for event in data.events[offset:]:
            if prev is not None:
                await asyncio.sleep(max(0, event.sec - prev) / speed)
            await ws.send_text(event.model_dump_json())
            prev = event.sec
        await ws.close()
    except LookupError:
        await ws.close(1008)
    except WebSocketDisconnect:
        return
