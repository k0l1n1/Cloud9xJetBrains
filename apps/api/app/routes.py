import asyncio
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.analytics import agent_health, analyze, library, map_health, replay, revision
from app.grid import Row
from app.models import Analysis, Catalog, Coverage, Filters, Game, Replay

router = APIRouter(prefix="/api/v1")


@router.get("/catalog")
def catalog() -> Catalog:
    return library(revision())


@router.get("/data/status")
@router.get("/data/coverage")
def status() -> Coverage:
    return catalog().coverage


@router.get("/data/agents")
def agents() -> list[Row]:
    return agent_health(revision())


@router.get("/data/maps")
def maps() -> list[Row]:
    return map_health(revision())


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
    origin = ws.headers.get("origin")
    try:
        allowed = not origin or urlsplit(origin).hostname in (
            "localhost",
            "127.0.0.1",
            "::1",
        )
    except ValueError:
        allowed = False
    if not allowed:
        await ws.close(code=1008)
        return
    await ws.accept()
    try:
        data = await asyncio.to_thread(replay, f"{game_id}.{number}")
        if offset > len(data.events):
            await ws.close(1008)
            return
        prev = None
        start = asyncio.get_running_loop().time()
        for event in data.events[offset:]:
            if prev is not None:
                # Anchor to the first timestamp. Stop sleeping as soon as the client leaves.
                delay = (
                    start
                    + (event.sec - prev) / speed
                    - asyncio.get_running_loop().time()
                )
                if delay > 0:
                    try:
                        async with asyncio.timeout(delay):
                            while True:
                                message = await ws.receive()
                                if message["type"] == "websocket.disconnect":
                                    return
                    except TimeoutError:
                        pass
            await ws.send_text(event.model_dump_json())
            if prev is None:
                prev = event.sec
        await ws.close()
    except LookupError:
        await ws.close(1008)
    except WebSocketDisconnect:
        return
