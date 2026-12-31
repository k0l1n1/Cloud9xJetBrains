"""Independent toy feed. No GRID content. For tests only."""

from copy import deepcopy
from datetime import UTC, datetime, timedelta
from pathlib import Path

import orjson
import zstandard
from app.grid import Row
from app.ingestion import ingest


def fixture(root: Path, state: Path, missing: bool = False, mutate=None) -> Row:
    names = {"11": "North", "22": "South"}
    roster = {}
    groups = []
    for t, name in names.items():
        members = []
        for i in range(5):
            pid = t + str(i)
            agent = ["cypher", "sage", "sova", "omen", "jett"][i]
            roster[pid] = dict(
                team_id=t,
                player_id=pid,
                player_name=name + str(i),
                character_name=agent,
            )
            members.append(
                dict(
                    id=pid,
                    position=dict(x=10 * i, y=10 * i),
                    inventory=dict(
                        items=[dict(id="operator" if i == 1 else "classic", quantity=1)]
                    ),
                    loadoutValue=2000,
                    money=300,
                )
            )
        groups.append(
            dict(id=t, players=members, side="defender" if t == "11" else "attacker")
        )
    gid = "test-map"
    sid = "12"
    game = dict(
        id=gid,
        map=dict(
            name="lotus", bounds=dict(min=dict(x=0, y=0), max=dict(x=10000, y=8000))
        ),
        teams=groups,
    )
    feeds = []
    casts = []

    def event(
        kind: str, actor: str = "0", target: str = "0", n: int = 0, full: bool = False
    ) -> Row:
        i = len(feeds) + 1
        stamp = (datetime(2026, 1, 1, tzinfo=UTC) + timedelta(seconds=i)).isoformat()
        a, action, b = kind.split("-")
        e = dict(
            id="e" + str(i),
            type=kind,
            action=action,
            actor=dict(
                id=actor,
                type=a,
                state=dict(teamId=actor[:2], game=dict(position=dict(x=5000, y=3000))),
            ),
            target=dict(id=target, type=b, state=dict(sequenceNumber=n)),
            seriesState=dict(games=[deepcopy(game)]) if full else {},
            includesFullState=full,
        )
        if kind == "player-killed-player":
            e["actor"]["stateDelta"] = dict(game=dict(weaponKills={"operator": 1}))
        if kind == "player-used-ability":
            casts.append(
                dict(
                    grid_event_id=e["id"],
                    series_id=sid,
                    in_grid=True,
                    game_id=gid,
                    player_id=actor,
                    quality="ok",
                    interpolated=dict(
                        position=dict(x=6200 + i, y=790 + i), view=dict(x=1, y=0)
                    ),
                    occurred_at=stamp,
                )
            )
        feeds.append(
            dict(
                seriesId=sid, id=str(i), occurredAt=stamp, sequenceNumber=i, events=[e]
            )
        )
        return e

    event("grid-started-feed", full=True).pop("seriesState")
    event("series-started-game", sid, gid, full=True)
    for i in range(1, 5):
        r = "r" + str(i)
        event("game-started-round", gid, r, i, True)
        event("round-ended-freezetime", r, "freeze", full=True)
        event("player-used-ability", "110", "trapwire")
        event("player-used-ability", "220", "trapwire")
        event("player-killed-player", "111", "224")
        event("team-won-round", "11" if i <= 3 else "22", r)
        event("game-ended-round", gid, r)
    event("grid-ended-feed", full=True).pop("seriesState")
    if mutate:
        mutate(feeds, casts)
    root.mkdir(exist_ok=True, parents=True)
    for file, rows in [("feed", feeds), ("supp", casts)]:
        if file == "supp" and missing:
            continue
        (root / file).write_bytes(
            zstandard.ZstdCompressor().compress(b"\n".join(map(orjson.dumps, rows)))
        )
    meta = dict(
        series_id=sid,
        file="feed",
        ability_supplement="supp",
        event="Test Cup",
        games={
            gid: dict(
                session="1",
                roster=roster,
                team1_id="11",
                team2_id="22",
                team1_name="North",
                team2_name="South",
                team1_score=3,
                team2_score=1,
                map="lotus",
                patch="test",
                winner_team_id="11",
                started_at="2026-01-01",
            )
        },
    )
    return ingest(meta, root, state)


if __name__ == "__main__":
    import os
    import tempfile

    from app.config import STATE

    if os.getenv("STRATOS_TEST") != "1" or STATE.name != "synthetic":
        raise SystemExit(
            "Set STRATOS_TEST=1 and use an isolated synthetic state directory."
        )
    with tempfile.TemporaryDirectory() as tmp:
        fixture(Path(tmp), STATE)
