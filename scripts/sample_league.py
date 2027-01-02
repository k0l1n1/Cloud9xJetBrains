"""Write a fictional league through the real importer. No GRID content and no real players.

Lets anyone open the full interface without the licensed files. It has its own state
folder and is never read by a normal start.
"""

import math
import random
import shutil
import sys
import tempfile
from datetime import UTC, datetime, timedelta
from pathlib import Path

import orjson
import zstandard

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.grid import Row
from app.ingestion import ingest
from app.maps import reference

EVENT = "Sample League (fictional)"
TEAMS = [
    "Harbor Foxes",
    "Night Lanterns",
    "Paper Cranes",
    "Copper Owls",
    "Tidal Nine",
    "Maple Static",
]
AGENTS = ["killjoy", "omen", "sova", "jett", "viper"]
KITS = {
    "killjoy": ["alarmbot", "turret"],
    "omen": ["dark-cover", "paranoia"],
    "sova": ["recon-bolt", "shock-bolt"],
    "jett": ["tailwind", "updraft"],
    "viper": ["toxic-screen", "poison-cloud"],
}
# The engine should find these. Night Lanterns repeat one Alarmbot spot and play a forward Operator.
HABIT = 1
ROUNDS = 24


def point(
    rng: random.Random, x: float, y: float, spread: float = 250
) -> dict[str, float]:
    return dict(x=x + rng.gauss(0, spread), y=y + rng.gauss(0, spread))


class Feed:
    def __init__(self, sid: str, start: datetime) -> None:
        self.sid, self.now = sid, start
        self.lines: list[Row] = []
        self.casts: list[Row] = []

    def add(
        self,
        kind: str,
        actor: str = "0",
        target: str = "0",
        wait: float = 0.5,
        **extra: object,
    ) -> None:
        self.now += timedelta(seconds=wait)
        i = len(self.lines) + 1
        stamp = self.now.isoformat()
        a, action, b = kind.split("-")
        where = extra.get("at")
        other = extra.get("other")
        event: Row = dict(
            id=f"{self.sid}-{i}",
            type=kind,
            action=action,
            actor=dict(
                id=actor,
                type=a,
                state=dict(
                    teamId=str(extra.get("team", "")),
                    game=dict(position=where) if where else {},
                ),
            ),
            target=dict(
                id=target,
                type=b,
                state=dict(
                    sequenceNumber=extra.get("n", 0),
                    game=dict(position=other) if other else {},
                ),
            ),
            seriesState=dict(games=[extra["game"]]) if "game" in extra else {},
            includesFullState="game" in extra,
        )
        if weapon := extra.get("weapon"):
            event["actor"]["stateDelta"] = dict(game=dict(weaponKills={weapon: 1}))
        if kind == "player-used-ability":
            self.casts.append(
                dict(
                    grid_event_id=event["id"],
                    series_id=self.sid,
                    in_grid=True,
                    game_id=extra["gid"],
                    player_id=actor,
                    quality="ok",
                    occurred_at=stamp,
                    interpolated=dict(position=where, view=dict(x=1, y=0)),
                )
            )
        if kind.startswith("grid-"):
            event.pop("seriesState")
        self.lines.append(
            dict(
                seriesId=self.sid,
                id=str(i),
                occurredAt=stamp,
                sequenceNumber=i,
                events=[event],
            )
        )


def play(
    sid: str,
    home: int,
    away: int,
    area: str,
    day: datetime,
    rng: random.Random,
    root: Path,
    state: Path,
) -> Row:
    spec = reference(area)
    assert spec
    sites: dict[str, tuple[float, float]] = spec["sites"]
    names = sorted(sites)
    middle = [sum(s[i] for s in sites.values()) / len(sites) for i in (0, 1)]
    # Fictional starting areas on opposite sides of the site line.
    spread = [
        max(s[i] for s in sites.values()) - min(s[i] for s in sites.values())
        for i in (0, 1)
    ]
    axis = 0 if spread[0] < spread[1] else 1
    gate = [middle[i] - (5000 if i == axis else 0) for i in (0, 1)]
    gid = f"sample-{sid}"
    pids = {t: [f"{t + 1}0{i}" for i in range(5)] for t in (home, away)}
    roster = {
        pid: dict(
            team_id=str(t + 1),
            player_id=pid,
            player_name=f"{TEAMS[t].split()[0]}{i + 1}",
            character_name=AGENTS[i],
        )
        for t, ids in pids.items()
        for i, pid in enumerate(ids)
    }
    feed = Feed(sid, day)
    wins = {home: 0, away: 0}
    bounds = dict(min=dict(x=0, y=0), max=dict(x=1, y=1))

    def snapshot(n: int, full: bool, op: str) -> Row:
        teams = []
        for t in (home, away):
            attack = (t == home) == (n <= ROUNDS // 2)
            members = []
            for i, pid in enumerate(pids[t]):
                x, y = gate if attack else sites[names[i % len(names)]]
                members.append(
                    dict(
                        id=pid,
                        position=point(rng, x, y),
                        inventory=dict(
                            items=[
                                dict(
                                    id="operator"
                                    if pid == op
                                    else "vandal"
                                    if full
                                    else "classic",
                                    quantity=1,
                                )
                            ]
                        ),
                        loadoutValue=(4700 if pid == op else 4200) if full else 800,
                        money=500,
                    )
                )
            teams.append(
                dict(
                    id=str(t + 1),
                    players=members,
                    side="attacker" if attack else "defender",
                )
            )
        return dict(id=gid, map=dict(name=area, bounds=bounds), teams=teams)

    feed.add("grid-started-feed", game={})
    feed.add("series-started-game", sid, gid, game=snapshot(1, False, ""))
    n = 0
    while max(wins.values()) < 13:
        n += 1
        attack, defend = (home, away) if n <= ROUNDS // 2 else (away, home)
        full = n not in (1, 2, 13, 14)
        sniper = (
            pids[defend][3]
            if full and rng.random() < (0.6 if defend == HABIT else 0.25)
            else ""
        )
        game = snapshot(n, full, sniper)
        rid = f"round-{n}"
        feed.add("game-started-round", gid, rid, n=n, game=game)

        def cast(
            team: int,
            i: int,
            x: float,
            y: float,
            wait: float,
            skill: int = 0,
            spread: float = 250,
        ) -> None:
            feed.add(
                "player-used-ability",
                pids[team][i],
                KITS[AGENTS[i]][skill],
                wait,
                gid=gid,
                team=team + 1,
                at=point(rng, x, y, spread),
            )

        favorite = names[1]
        if defend == HABIT and rng.random() < 0.75:
            x, y = sites[favorite]
            cast(defend, 0, x + 900, y - 600, 2, spread=90)
        elif rng.random() < 0.6:
            x, y = sites[rng.choice(names)]
            angle = rng.random() * math.tau
            cast(defend, 0, x + 1500 * math.cos(angle), y + 1500 * math.sin(angle), 2)
        cast(defend, 4, *sites[rng.choice(names)], 1)
        feed.add("round-ended-freezetime", rid, "freezetime-1", 5, game=game)
        target = rng.choice(names)
        tx, ty = sites[target]
        for team, i, skill in ((attack, 2, 0), (attack, 1, 0), (defend, 2, 0)):
            if rng.random() < 0.7:
                cast(team, i, tx, ty, rng.uniform(2, 6), skill, 900)
        if sniper:
            x, y = sites[rng.choice(names)]
            ahead = 1800 if defend == HABIT else 200
            at = point(
                rng, x - (ahead if axis == 0 else 0), y - (ahead if axis == 1 else 0)
            )
            feed.add(
                "player-damaged-player",
                sniper,
                pids[attack][0],
                rng.uniform(1, 5),
                team=defend + 1,
                at=at,
                other=point(rng, *gate),
            )
        strong = 0.56 if attack == HABIT else 0.44 if defend == HABIT else 0.5
        winner = attack if rng.random() < strong else defend
        if max(wins.values()) == 12 and min(wins.values()) == 11:
            winner = max(wins, key=lambda t: wins[t])
        loser = defend if winner == attack else attack
        first = winner if rng.random() < 0.7 else loser
        if first == loser:
            feed.add(
                "player-killed-player",
                pids[loser][3],
                pids[winner][4],
                rng.uniform(3, 10),
                team=loser + 1,
                weapon="operator" if pids[loser][3] == sniper else "vandal",
                at=point(rng, tx, ty, 900),
                other=point(rng, tx, ty, 900),
            )
        planted = winner == attack or rng.random() < 0.35
        for k, victim in enumerate(pids[loser]):
            if k == 2 and planted:
                feed.add(
                    "player-completed-plantBomb",
                    pids[attack][1],
                    "plantBomb",
                    4,
                    team=attack + 1,
                    at=point(rng, tx, ty, 150),
                )
            killer = pids[winner][rng.choice([0, 1, 2, 3])]
            feed.add(
                "player-killed-player",
                killer,
                victim,
                rng.uniform(3, 14),
                team=winner + 1,
                weapon="operator" if killer == sniper else "vandal",
                at=point(rng, tx, ty, 900),
                other=point(rng, tx, ty, 900),
            )
        wins[winner] += 1
        feed.add("team-won-round", str(winner + 1), rid, 1)
        feed.add("game-ended-round", gid, rid)
    feed.add("grid-ended-feed", game={})
    root.mkdir(parents=True, exist_ok=True)
    for name, lines in (("feed", feed.lines), ("casts", feed.casts)):
        (root / name).write_bytes(
            zstandard.ZstdCompressor().compress(b"\n".join(map(orjson.dumps, lines)))
        )
    champion = max(wins, key=lambda t: wins[t])
    meta = dict(
        series_id=sid,
        file="feed",
        ability_supplement="casts",
        event=EVENT,
        games={
            gid: dict(
                session="1",
                roster=roster,
                map=area,
                patch="sample",
                winner_team_id=str(champion + 1),
                started_at=day.date().isoformat(),
                **{
                    f"team{i}_{k}": v
                    for i, t in ((1, home), (2, away))
                    for k, v in (
                        ("id", str(t + 1)),
                        ("name", TEAMS[t]),
                        ("score", wins[t]),
                    )
                },
            )
        },
    )
    return ingest(meta, root, state)


def build(state: Path, meetings: int = 2) -> int:
    """Every pair meets on each map. Returns the number of imported series."""
    rng = random.Random(6)
    day = datetime(2026, 1, 5, 18, tzinfo=UTC)
    count = 0
    with tempfile.TemporaryDirectory() as tmp:
        for _ in range(meetings):
            for area in ("lotus", "haven"):
                for home in range(len(TEAMS)):
                    for away in range(home + 1, len(TEAMS)):
                        count += 1
                        audit = play(
                            str(900000 + count),
                            home,
                            away,
                            area,
                            day,
                            rng,
                            Path(tmp) / str(count),
                            state,
                        )
                        if audit["excluded"]:
                            raise RuntimeError(
                                f"Sample series rejected: {audit['reasons']}"
                            )
                        day += timedelta(days=1)
    return count


def prepare(state: Path) -> None:
    marker = state / "SAMPLE"
    if marker.is_file():
        return
    if state.exists() and any(state.iterdir()):
        raise SystemExit(f"{state} holds other files. Choose an empty folder.")
    shutil.rmtree(state, ignore_errors=True)
    state.mkdir(parents=True)
    print(f"Created {build(state)} fictional series.")
    marker.write_text(
        "Fictional data made by scripts/sample_league.py\n", encoding="utf8"
    )


if __name__ == "__main__":
    prepare(Path(sys.argv[1]))
