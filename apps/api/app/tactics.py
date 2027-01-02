"""Operator setups over time, round situations and compositions. Counts carry their rounds."""

import math
import tempfile
from collections import Counter, defaultdict
from collections.abc import Callable
from functools import lru_cache
from statistics import median
from typing import Literal

import duckdb
from fastapi import APIRouter

from app.agents import display, identity
from app.analytics import CAST, KILL, anchor, library, revision
from app.config import STATE
from app.grid import Row
from app.maps import reference
from app.models import Game
from app.preparation import Scope, choose, field, take

router = APIRouter(prefix="/api/v1")
WIDE = 20  # series in the all-maps view
FORWARD = 10  # m closer to the attackers' freeze-end average than the nearest site
BANDS = (("0–20s", 0, 20), ("20–40s", 20, 40), ("40–60s", 40, 60), ("60s+", 60, 9999))
PISTOLS = (1, 13)


def buy(value: int) -> str:
    """Team loadout value at freeze end, all five players."""
    return (
        "Eco"
        if value < 5000
        else "Light"
        if value < 10000
        else "Half"
        if value < 20000
        else "Full"
    )


def rate(pool: list[str], hits: set[str]) -> Row:
    refs = [r for r in pool if r in hits]
    return dict(hits=len(refs), total=len(pool), refs=refs)


def database(games: list[Game], tables: tuple[str, ...]) -> duckdb.DuckDBPyConnection:
    db = duckdb.connect(
        config={
            "threads": 2,
            "memory_limit": "384MB",
            "temp_directory": tempfile.gettempdir(),
        }
    )
    sids = sorted({g.sid for g in games})
    for table in tables:
        db.read_parquet(
            [str(STATE / sid / (table + ".parquet")) for sid in sids]
        ).create_view(table)
    return db


@lru_cache(maxsize=32)
def entrance(version: int, area: str) -> tuple[float, float] | None:
    """Average attacker position at freeze end, over every imported round on the map."""
    games = [g for g in library(version).games if g.map == area]
    if not games:
        return None
    with database(games, ("roster", "rounds")) as db:
        found = db.execute(
            """select avg(x),avg(y) from roster join rounds using(rid)
            where side='attacker' and x is not null and list_contains(?,gid)""",
            [[g.gid for g in games]],
        ).fetchone()
    return (found[0], found[1]) if found and found[0] is not None else None


def depth(
    area: str, x: float, y: float, gate: tuple[float, float] | None
) -> str | None:
    """Straight-line depth relative to the nearest site. It says nothing about a held angle."""
    spec = reference(area)
    if not spec or not spec["sites"] or not gate:
        return None
    site = min(spec["sites"].values(), key=lambda s: math.dist(s, (x, y)))
    ahead = (math.dist(site, gate) - math.dist((x, y), gate)) / 100
    return "Forward" if ahead >= FORWARD else "Deep" if ahead <= -FORWARD else "On site"


# Some feeds credit a plant to the team only. Those rows have no position.
PLANTS = ("player-completed-plantBomb", "team-completed-plantBomb")
# The last of these events decides whether a player ended the round alive.
LIFE = (
    KILL,
    "player-selfkilled-player",
    "player-teamkilled-player",
    "player-revived-player",
    "player-selfrevived-player",
)


def load(pairs: list[tuple[Game, str]]) -> dict[str, list[Row]]:
    """One row per team round with economy, first kill, plant and outcome."""
    if not pairs:
        return {}
    games = list({g.gid: g for g, _ in pairs}.values())
    with database(games, ("rounds", "roster", "events")) as db:
        db.execute(
            "create temp table picked as select unnest(?::varchar[]) gid,unnest(?::varchar[]) team",
            [[g.gid for g, _ in pairs], [t for _, t in pairs]],
        )
        rows = db.execute(
            """with money as (select rid,team,any_value(side) side,
                if(count(value)=5,sum(value),null) worth,
                if(count(items)=5,bool_or(list_contains(items,'operator')),null) op
                from roster group by all),
            firsts as (select rid,team first_team from events where kind=?
                qualify row_number() over(partition by rid order by stamp,seq,ordinal)=1),
            plants as (select rid,min(sec) sec,arg_min(x,sec) x,arg_min(y,sec) y from events
                where list_contains(?,kind) group by rid)
            select picked.team,r.rid,r.gid,r.sid,r.n,r.winner=picked.team win,a.side,a.worth,b.worth other,
                a.op,first_team=picked.team opener,p.sec plant,p.x px,p.y py
            from picked join rounds r using(gid) join money a on a.rid=r.rid and a.team=picked.team
            join money b on b.rid=r.rid and b.team<>picked.team
            left join firsts f on f.rid=r.rid left join plants p on p.rid=r.rid
            order by r.start,r.n""",
            [KILL, list(PLANTS)],
        )
        keys = [c[0] for c in rows.description]
        out: dict[str, list[Row]] = defaultdict(list)
        for entry in rows.fetchall():
            row = dict(zip(keys, entry, strict=True))
            out[row["team"]].append(row)
    return out


def gap(r: Row, mine: tuple[str, ...], theirs: tuple[str, ...]) -> bool:
    return (
        r["worth"] is not None
        and r["other"] is not None
        and r["n"] not in PISTOLS
        and buy(r["worth"]) in mine
        and buy(r["other"]) in theirs
    )


# Every situation reports rounds won. The eligibility test never reads the outcome.
SITUATIONS: list[tuple[str, str, Callable[[Row], bool]]] = [
    ("Pistol rounds", "Rounds 1 and 13.", lambda r: r["n"] in PISTOLS),
    (
        "Full buy against full buy",
        "Both teams carry 20,000 or more at freeze end. Pistol rounds excluded.",
        lambda r: gap(r, ("Full",), ("Full",)),
    ),
    (
        "Against a weaker buy",
        "Own loadout 20,000 or more, opponent under 10,000.",
        lambda r: gap(r, ("Full",), ("Eco", "Light")),
    ),
    (
        "On a weaker buy",
        "Own loadout under 10,000, opponent 20,000 or more.",
        lambda r: gap(r, ("Eco", "Light"), ("Full",)),
    ),
    (
        "After getting the first kill",
        "First opposing kill credited to the team.",
        lambda r: r["opener"] is True,
    ),
    (
        "After losing the first player",
        "First opposing kill credited to the other team.",
        lambda r: r["opener"] is False,
    ),
    (
        "After planting",
        "Attack rounds with a recorded plant.",
        lambda r: r["side"] == "attacker" and r["plant"] is not None,
    ),
    (
        "Retakes",
        "Defense rounds with a recorded plant.",
        lambda r: r["side"] == "defender" and r["plant"] is not None,
    ),
    (
        "With an Operator",
        "Team holds at least one Operator at freeze end.",
        lambda r: r["op"] is True,
    ),
    ("Overtime", "Round 25 onward.", lambda r: r["n"] > 24),
]


def situations(rows: list[Row], others: dict[str, list[Row]]) -> list[Row]:
    wins = {r["rid"] for r in rows if r["win"]}
    result = []
    for name, formula, fits in SITUATIONS:
        pool = [r["rid"] for r in rows if fits(r)]
        rates = []
        for group in others.values():
            sample = [r["win"] for r in group if fits(r)]
            if len(sample) >= 10:
                rates.append(sum(sample) / len(sample))
        result.append(
            dict(
                **rate(pool, wins),
                eligible=pool,
                name=name,
                formula=formula,
                teams=len(rates),
                peer=sum(rates) / len(rates) if len(rates) >= 4 else None,
            )
        )
    return result


def sites(area: str, rows: list[Row]) -> Row:
    """Where attack rounds were planted. Rounds without a plant stay in the total."""
    spec = (reference(area) or {}).get("sites") or {}
    attacks = [r for r in rows if r["side"] == "attacker"]
    found: dict[str, list[Row]] = defaultdict(list)
    for r in attacks:
        if r["plant"] is not None and r["px"] is not None and spec:
            found[
                min(spec, key=lambda k: math.dist(spec[k], (r["px"], r["py"])))
            ].append(r)
    return dict(
        total=len(attacks),
        planted=sum(r["plant"] is not None for r in attacks),
        unknown=sum(r["plant"] is not None and r["px"] is None for r in attacks),
        sites=[
            dict(
                site=k,
                refs=[r["rid"] for r in v],
                won=sum(r["win"] for r in v),
                median=median(r["plant"] for r in v),
            )
            for k, v in sorted(found.items())
        ],
    )


def compositions(games: list[Game], team: str, rows: list[Row]) -> list[Row]:
    rounds: dict[str, list[Row]] = defaultdict(list)
    for r in rows:
        rounds[r["gid"]].append(r)
    groups: dict[tuple[str, ...], list[Game]] = defaultdict(list)
    for g in games:
        agents = tuple(sorted(identity(p.agent) for p in g.roster if p.team == team))
        if len(agents) == 5:
            groups[agents].append(g)
    return [
        dict(
            agents=[display(a) for a in agents],
            maps=len(gs),
            wins=sum(g.winner == team for g in gs),
            first=min(g.date for g in gs),
            last=max(g.date for g in gs),
            rounds=sum(len(rounds[g.gid]) for g in gs),
            round_wins=sum(r["win"] for g in gs for r in rounds[g.gid]),
            refs=[r["rid"] for g in gs for r in rounds[g.gid]],
            players=sorted(
                {
                    (p.name, display(p.agent))
                    for g in gs
                    for p in g.roster
                    if p.team == team
                }
            ),
        )
        for agents, gs in sorted(
            groups.items(),
            key=lambda e: (len(e[1]), max(g.date for g in e[1])),
            reverse=True,
        )
    ]


def pools(
    version: int, team: str, ids: dict[str, str], until: str, patch: str
) -> list[Row]:
    """Each current player's agents on every imported map up to the report's end date."""
    seen: dict[str, Counter[str]] = defaultdict(Counter)
    last: dict[str, dict[str, str]] = defaultdict(dict)
    for g in library(version).games:
        if until and g.date > until or patch and g.patch != patch:
            continue
        for p in g.roster:
            if p.pid in ids and p.team == team:
                name = display(p.agent)
                seen[p.pid][name] += 1
                last[p.pid][name] = max(last[p.pid].get(name, ""), g.date)
    return [
        dict(
            player=pid,
            name=ids[pid],
            maps=sum(c.values()),
            agents=[
                dict(agent=a, maps=n, last=last[pid][a]) for a, n in c.most_common(6)
            ],
        )
        for pid, c in sorted(seen.items(), key=lambda e: -sum(e[1].values()))
    ]


def sniper(
    games: list[Game],
    team: str,
    rows: list[Row],
    weapon: str,
    version: int,
) -> Row:
    """Freeze-end holders, how long the weapon stays with them, and where they were seen."""
    area = {g.gid: g.map for g in games}
    one = len(set(area.values())) == 1
    meta = {r["rid"]: r for r in rows}
    if not games or not rows:
        return dict(holders=[], known=0, held=0, double=0, economy=[], runs={})
    with database(games, ("rounds", "roster", "events")) as db:
        people = db.execute(
            """select rid,pid,name,agent,side,x,y,items is not null,coalesce(list_contains(items,?),false)
            from roster where team=? and list_contains(?,rid)""",
            [weapon, team, list(meta)],
        ).fetchall()
        held = [p for p in people if p[8]]
        db.execute(
            "create temp table held as select unnest(?::varchar[]) rid,unnest(?::varchar[]) pid",
            [[p[0] for p in held], [p[1] for p in held]],
        )
        seen = db.execute(
            """with marks as (
                select e.rid,e.actor pid,e.x,e.y,e.sec,e.eid,e.kind,e.stamp,e.seq from events e
                    join held h on h.rid=e.rid and h.pid=e.actor where e.x is not null and e.sec>=0
                union all select e.rid,e.target,e.tx,e.ty,e.sec,e.eid,e.kind,e.stamp,e.seq from events e
                    join held h on h.rid=e.rid and h.pid=e.target where e.tx is not null and e.sec>=0)
            select rid,pid,x,y,sec,eid,kind,
                case when sec<20 then 0 when sec<40 then 1 when sec<60 then 2 else 3 end band
            from marks qualify row_number() over(partition by rid,pid,band order by stamp,seq)=1"""
        ).fetchall()
        fights = db.execute(
            """select e.rid,e.actor,e.target,e.weapon,e.eid,e.sec,
            row_number() over(partition by e.rid order by e.stamp,e.seq,e.ordinal)=1
            from events e where e.kind=? and list_contains(?,e.rid)""",
            [KILL, list(meta)],
        ).fetchall()
        ends = db.execute(
            """select rid,target,kind from events where list_contains(?,kind) and list_contains(?,rid)
            qualify row_number() over(partition by rid,target order by stamp desc,seq desc,ordinal desc)=1""",
            [list(LIFE), list(meta)],
        ).fetchall()
    known = {p[0] for p in people} - {p[0] for p in people if not p[7]}
    owners: dict[str, set[str]] = defaultdict(set)
    for p in held:
        owners[p[0]].add(p[1])
    died = {(rid, pid) for rid, pid, kind in ends if "revived" not in kind}
    names = {p[1]: p[2] for p in people}
    marks: dict[tuple[str, str], list[Row]] = defaultdict(list)
    for rid, pid, x, y, sec, eid, kind, band in seen:
        where = area[meta[rid]["gid"]]
        marks[pid, meta[rid]["side"]].append(
            dict(
                rid=rid,
                x=x,
                y=y,
                sec=sec,
                eid=eid,
                band=band,
                zone=depth(where, x, y, entrance(version, where)),
                cast=kind == CAST,
            )
        )
    holders = []
    for pid in sorted(
        {p[1] for p in held}, key=lambda i: -sum(p[1] == i for p in held)
    ):
        mine = [p for p in people if p[1] == pid and p[7]]
        sides = []
        for side in ("defender", "attacker"):
            pool = [p[0] for p in mine if p[4] == side]
            hits = {p[0] for p in mine if p[4] == side and p[8]}
            if not pool:
                continue
            windows = []
            for i, (name, start, _) in enumerate(BANDS):
                spots = [m for m in marks[pid, side] if m["band"] == i]
                zones = Counter(m["zone"] for m in spots if m["zone"])
                windows.append(
                    dict(
                        name=name,
                        start=start,
                        observed=len(spots),
                        zones=dict(zones),
                        place=common(games[0].map, spots) if one else None,
                        # Pooled maps share no coordinates, so only the depth travels.
                        marks=spots
                        if one
                        else [dict(rid=m["rid"], zone=m["zone"]) for m in spots],
                    )
                )
            sides.append(dict(**rate(pool, hits), side=side, windows=windows))
        kills = [f for f in fights if f[1] == pid and f[3] == weapon]
        opened = [
            f for f in fights if f[6] and pid in owners.get(f[0], ()) and pid in f[1:3]
        ]
        holders.append(
            dict(
                player=pid,
                name=names[pid],
                agents=dict(Counter(display(p[3]) for p in mine if p[8])),
                **rate([p[0] for p in mine], {p[0] for p in mine if p[8]}),
                sides=sides,
                kills=len(kills),
                kill_refs=sorted({f[0] for f in kills}),
                duels=rate(
                    [f[0] for f in opened], {f[0] for f in opened if f[1] == pid}
                ),
            )
        )
    economy = []
    for level in ("Eco", "Light", "Half", "Full"):
        pool = [
            r["rid"]
            for r in rows
            if r["worth"] is not None and r["rid"] in known and buy(r["worth"]) == level
        ]
        economy.append(dict(**rate(pool, set(owners)), name=level))
    return dict(
        holders=holders,
        known=len(known),
        held=len(known & set(owners)),
        double=sum(len(v) > 1 for v in owners.values()),
        economy=economy,
        runs=ownership(rows, owners, known, died),
    )


def common(area: str, spots: list[Row]) -> Row | None:
    """Densest recorded 5 m area in a window, when at least three rounds share it."""
    best: list[Row] = []
    for m in spots:
        near = [
            q for q in spots if math.dist((q["x"], q["y"]), (m["x"], m["y"])) <= 500
        ]
        if len(near) > len(best):
            best = near
    if len(best) < 3:
        return None
    x = sum(q["x"] for q in best) / len(best)
    y = sum(q["y"] for q in best) / len(best)
    return dict(
        place=anchor(area, x, y).removeprefix("centered "),
        rounds=len(best),
        refs=[q["rid"] for q in best],
    )


def ownership(
    rows: list[Row],
    owners: dict[str, set[str]],
    known: set[str],
    died: set[tuple[str, str]],
) -> Row:
    """Follow holders between consecutive rounds of a half. Inventory only, never a purchase."""
    follow = {(r["gid"], r["n"]): r["rid"] for r in rows}
    result: dict[str, list[str]] = {
        "kept": [],
        "regained": [],
        "moved": [],
        "gone": [],
    }
    for r in rows:
        rid = r["rid"]
        after = follow.get((r["gid"], r["n"] + 1))
        # Loadouts reset at halftime and in every overtime round.
        if r["n"] == 12 or r["n"] >= 24 or not after or after not in known:
            continue
        for pid in owners.get(rid, set()):
            if pid in owners.get(after, set()):
                result["regained" if (rid, pid) in died else "kept"].append(after)
            elif owners.get(after):
                result["moved"].append(after)
            else:
                result["gone"].append(after)
    return dict(result)


@lru_cache(maxsize=4)
def scout(version: int, params: str, weapon: str) -> Row:
    s = Scope.model_validate_json(params)
    games = library(version).games
    profiles = {}
    for name, team in (("rival", s.opponent), ("ours", s.team)):
        picked = take(choose(games, s, team), s.recent)
        peers = field(games, s, team)
        data = load([(g, team) for g in picked] + peers)
        rows = [r for r in data.pop(team, []) if not s.side or r["side"] == s.side]
        others = {
            t: [r for r in v if not s.side or r["side"] == s.side]
            for t, v in data.items()
        }
        # One map rarely holds enough Operator rounds. Depth is relative, so maps can be pooled.
        broad = [
            g
            for m in dict.fromkeys(g.map for g in games)
            for g in choose(games, s.model_copy(update=dict(map=m)), team)
        ]
        broad = take(sorted(broad, key=lambda g: (g.date, g.sid), reverse=True), WIDE)
        latest = max((g.date for g in picked), default="")
        roster = {
            p.pid: p.name
            for g in reversed(picked[:5])
            for p in g.roster
            if p.team == team
        }
        profiles[name] = dict(
            team=team,
            operator=sniper(picked, team, rows, weapon, version),
            everywhere=sniper(
                broad,
                team,
                [
                    r
                    for r in load([(g, team) for g in broad]).get(team, [])
                    if not s.side or r["side"] == s.side
                ],
                weapon,
                version,
            ),
            situations=situations(rows, others),
            sites=sites(s.map, rows),
            compositions=compositions(picked, team, rows),
            pools=pools(version, team, roster, latest, s.patch),
        )
    return dict(weapon=weapon, map=s.map, forward=FORWARD, **profiles)


@router.post("/preparation/scout")
def tendencies(scope: Scope, weapon: Literal["operator", "odin"] = "operator") -> Row:
    return scout(revision(), scope.model_dump_json(), weapon)
