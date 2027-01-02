"""Find rounds that looked alike at a chosen moment. Nothing after that moment is compared."""

from dataclasses import dataclass
from functools import lru_cache
from typing import Literal

import numpy as np
from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.agents import display, identity
from app.analytics import CAST, library, revision
from app.grid import Row
from app.maps import reference
from app.models import ID
from app.signature import CLASSES, category
from app.tactics import LIFE, PLANTS, buy, database

router = APIRouter(prefix="/api/v1")
# Set by hand before the retrieval check in docs/MODEL_VALIDATION.md. Not tuned on it.
WEIGHTS = {
    "utility": 0.3,
    "positions": 0.25,
    "economy": 0.2,
    "agents": 0.15,
    "fight": 0.1,
}
LEVELS = ("Eco", "Light", "Half", "Full")
GROUPS = (*CLASSES, "other")


class Search(BaseModel):
    rid: ID
    team: ID
    moment: Literal[0, 20, 40] = 20
    among: ID | None = None
    outcome: Literal["any", "won", "lost"] = "any"
    limit: int = Field(default=8, ge=1, le=30)


@dataclass
class Table:
    """One row per team round on a map, with features cut at the chosen second."""

    rows: list[Row]
    at: dict[tuple[str, str], int]
    utility: np.ndarray
    positions: np.ndarray
    economy: np.ndarray
    agents: np.ndarray
    fight: np.ndarray
    plants: np.ndarray
    roster: list[str]
    sites: list[str]


def nearest(places: list[tuple[float, float]]) -> str:
    """SQL for the index of the closest site. Only catalog numbers enter the text."""
    terms = ",".join(
        f"(px-({float(x):.4f}))**2+(py-({float(y):.4f}))**2" for x, y in places
    )
    return f"list_position([{terms}],list_min([{terms}]))-1" if places else "0"


@lru_cache(maxsize=4)
def table(version: int, area: str, moment: int) -> Table:
    games = {g.gid: g for g in library(version).games if g.map == area}
    spec = (reference(area) or {}).get("sites") or {}
    names = sorted(spec)
    closest = nearest([spec[k] for k in names])
    with database(list(games.values()), ("rounds", "roster", "events")) as db:
        db.execute(
            "create temp table picked as select unnest(?::varchar[]) gid", [list(games)]
        )
        rows = db.execute(
            """with sides as (select rid,team,any_value(side) side,if(count(value)=5,sum(value),null) worth,
                coalesce(bool_or(list_contains(items,'operator')),false) op from roster group by all)
            select r.rid,r.sid,r.gid,r.n,a.team,a.side,r.winner=a.team win,a.worth,b.worth other,a.op,b.op other_op
            from rounds r join picked using(gid) join sides a using(rid)
            join sides b on b.rid=r.rid and b.team<>a.team order by r.start,r.n,a.team"""
        ).fetchall()
        casts = db.execute(
            f"""with c as (select e.rid,p.team,e.target,e.x px,e.y py from events e
                join roster p on p.rid=e.rid and p.pid=e.actor join rounds r on r.rid=e.rid join picked using(gid)
                where e.kind=? and e.sec<? and e.x is not null)
            select rid,team,target,{closest} site,count(*) from c group by all""",
            [CAST, moment],
        ).fetchall()
        # Last recorded position before the moment, or the freeze-end snapshot.
        spots = db.execute(
            f"""with marks as (
                select e.rid,e.actor pid,e.x px,e.y py,e.sec from events e where e.x is not null and e.sec<? and e.sec>=0
                union all select e.rid,e.target,e.tx,e.ty,e.sec from events e where e.tx is not null and e.sec<? and e.sec>=0
                union all select rid,pid,x,y,-1 from roster where x is not null),
            final as (select * from marks qualify row_number() over(partition by rid,pid order by sec desc)=1)
            select f.rid,p.team,{closest} site,count(*) from final f join roster p using(rid,pid)
            join rounds r on r.rid=f.rid join picked using(gid) group by all""",
            [moment, moment],
        ).fetchall()
        kills = db.execute(
            """with final as (select e.rid,e.target,e.kind from events e join rounds r on r.rid=e.rid
                join picked using(gid) where list_contains(?,e.kind) and e.sec<?
                qualify row_number() over(partition by e.rid,e.target order by e.stamp desc,e.seq desc,e.ordinal desc)=1)
            select f.rid,p.team,count(*) from final f join roster p on p.rid=f.rid and p.pid=f.target
            where not contains(f.kind,'revived') group by all""",
            [list(LIFE), moment],
        ).fetchall()
        planted = db.execute(
            f"""with f as (select e.rid,arg_min(e.x,e.sec) px,arg_min(e.y,e.sec) py,min(e.sec) sec
                from events e join rounds r on r.rid=e.rid
                join picked using(gid) where list_contains(?,e.kind) group by e.rid)
            select rid,if(px is null,-1,{closest}) site,sec from f""",
            [list(PLANTS)],
        ).fetchall()
    data = [
        dict(
            zip(
                "rid sid gid n team side win worth other op other_op".split(),
                r,
                strict=True,
            )
        )
        for r in rows
    ]
    at = {(r["rid"], r["team"]): i for i, r in enumerate(data)}
    wide = max(len(names), 1)
    utility = np.zeros((len(data), len(GROUPS) * wide), dtype=np.float32)
    for rid, team, skill, site, n in casts:
        if (i := at.get((rid, team))) is not None:
            utility[i, GROUPS.index(category(skill)) * wide + int(site)] += n
    positions = np.zeros((len(data), wide), dtype=np.float32)
    for rid, team, site, n in spots:
        if (i := at.get((rid, team))) is not None:
            positions[i, int(site)] += n
    lost = {(rid, team): n for rid, team, n in kills}
    roster = sorted({identity(p.agent) for g in games.values() for p in g.roster})
    index = {a: i for i, a in enumerate(roster)}
    picks: dict[tuple[str, str], np.ndarray] = {}
    for g in games.values():
        for t in g.teams:
            vec = np.zeros(len(roster), dtype=np.float32)
            for p in g.roster:
                if p.team == t:
                    vec[index[identity(p.agent)]] = 1
            picks[g.gid, t] = vec
    other = {
        (g.gid, t): next(k for k in g.teams if k != t)
        for g in games.values()
        for t in g.teams
    }
    economy = np.full((len(data), 4), np.nan, dtype=np.float32)
    fight = np.zeros((len(data), 2), dtype=np.float32)
    plants = np.full(len(data), -1, dtype=np.int8)
    where = {rid: (int(site), sec) for rid, site, sec in planted}
    for i, r in enumerate(data):
        r["date"] = games[r["gid"]].date
        r["opponent"] = other[r["gid"], r["team"]]
        if r["worth"] is not None and r["other"] is not None:
            economy[i] = (
                LEVELS.index(buy(r["worth"])),
                LEVELS.index(buy(r["other"])),
                r["op"],
                r["other_op"],
            )
        fight[i, 0] = lost.get((r["rid"], r["opponent"]), 0) - lost.get(
            (r["rid"], r["team"]), 0
        )
        site, sec = where.get(r["rid"], (-1, None))
        plants[i] = site
        r["planted"] = sec is not None and sec < moment
        fight[i, 1] = r["planted"]
    agents = (
        np.stack([picks[r["gid"], r["team"]] for r in data])
        if data
        else np.zeros((0, len(roster)))
    )
    return Table(
        data, at, utility, positions, economy, agents, fight, plants, roster, names
    )


def parts(t: Table, i: int, pool: np.ndarray) -> dict[str, np.ndarray]:
    """Similarity from 0 to 1 for each group. NaN marks information missing from either round."""
    a, b = t.utility[i], t.utility[pool]
    overlap = np.minimum(a, b).sum(axis=1)
    total = np.maximum(a, b).sum(axis=1)
    # Two rounds without any recorded utility agree with each other.
    utility = np.where(total > 0, overlap / np.maximum(total, 1), 1.0)
    spread = np.abs(t.positions[i] - t.positions[pool]).sum(axis=1)
    people = t.positions[i].sum() + t.positions[pool].sum(axis=1)
    money = np.abs(t.economy[i] - t.economy[pool])
    return {
        "utility": utility,
        "positions": 1 - spread / np.maximum(people, 1),
        "economy": 1
        - (
            money[:, 0] / 3 * 0.35
            + money[:, 1] / 3 * 0.35
            + money[:, 2] * 0.2
            + money[:, 3] * 0.1
        ),
        "agents": (t.agents[i] * t.agents[pool]).sum(axis=1) / 5,
        "fight": np.clip(1 - np.abs(t.fight[i, 0] - t.fight[pool, 0]) / 3, 0, 1)
        * (t.fight[i, 1] == t.fight[pool, 1]),
    }


def combine(groups: dict[str, np.ndarray]) -> np.ndarray:
    """Weighted mean of the groups that exist for both rounds."""
    values = np.stack([groups[k] for k in WEIGHTS])
    weights = np.array(list(WEIGHTS.values()))[:, None]
    present = ~np.isnan(values)
    result: np.ndarray = (np.where(present, values, 0) * weights).sum(axis=0) / (
        present * weights
    ).sum(axis=0)
    return result


def words(t: Table, i: int, j: int) -> tuple[list[str], list[str]]:
    """Reasons and differences in recorded facts, without outcomes."""
    a, b = t.rows[i], t.rows[j]
    same: list[str] = []
    apart: list[str] = []
    if a["worth"] is not None and b["worth"] is not None:
        mine, theirs = [
            f"{buy(r['worth'])} buy against {buy(r['other']).lower()}" for r in (a, b)
        ]
        (same if mine == theirs else apart).append(theirs)
        if a["op"] != b["op"]:
            apart.append("Operator held" if b["op"] else "No Operator")
        elif a["op"]:
            same.append("Operator held")
    shared = [t.roster[k] for k in np.flatnonzero(t.agents[i] * t.agents[j])]
    (same if len(shared) >= 4 else apart).append(f"{len(shared)}/5 agents shared")
    wide = max(len(t.sites), 1)
    low, high = np.minimum(t.utility[i], t.utility[j]), t.utility[i] - t.utility[j]
    label = {
        "setup": "setup",
        "recon": "recon",
        "smoke": "smoke",
        "flash": "flash",
        "deny": "damage",
        "move": "movement",
        "other": "other",
    }

    def describe(k: int) -> str:
        site = t.sites[k % wide] if t.sites else ""
        return f"{label[GROUPS[k // wide]]} utility near {site}".strip()

    same += [describe(int(k)) for k in np.argsort(-low)[:2] if low[k] > 0]
    k = int(np.argmax(np.abs(high)))
    if abs(high[k]) >= 1:
        apart.append(("Less " if high[k] > 0 else "More ") + describe(k))
    lead = [int(t.fight[x, 0]) for x in (i, j)]
    text = (
        "Even numbers"
        if not lead[1]
        else f"{abs(lead[1])} player{'s' if abs(lead[1]) > 1 else ''} {'up' if lead[1] > 0 else 'down'}"
    )
    (same if lead[0] == lead[1] else apart).append(text)

    def first(text: str) -> str:
        return text[:1].upper() + text[1:]

    return [first(x) for x in same[:5]], [first(x) for x in apart[:4]]


def find(version: int, s: Search) -> Row:
    game = next(
        (g for g in library(version).games if g.gid == s.rid.partition(".")[0]), None
    )
    if not game or s.team not in game.teams:
        raise LookupError("Unknown round")
    t = table(version, game.map, s.moment)
    if (i := t.at.get((s.rid, s.team))) is None:
        raise LookupError("Unknown round")
    me = t.rows[i]
    pool = np.array(
        [
            j
            for j, r in enumerate(t.rows)
            if r["rid"] != s.rid
            and r["side"] == me["side"]
            and (not s.among or r["team"] == s.among)
        ],
        dtype=int,
    )
    missing = [] if me["worth"] is not None and me["other"] is not None else ["economy"]
    if not t.sites:
        missing.append("site positions")
    base = dict(
        query={k: me[k] for k in ("rid", "team", "side", "n", "date", "opponent")},
        moment=s.moment,
        pool=len(pool),
        weights=WEIGHTS,
        missing=missing,
    )
    if not len(pool):
        return dict(**base, matches=[], won=0)
    groups = parts(t, i, pool)
    score = combine(groups)
    order = np.argsort(-score, kind="stable")
    # Filter by outcome only after scoring, so a result cannot influence similarity.
    chosen = [
        int(k)
        for k in order
        if s.outcome == "any" or t.rows[pool[k]]["win"] == (s.outcome == "won")
    ][: s.limit]
    teams = {k: n for g in library(version).games for k, n in g.teams.items()}
    matches = []
    for k in chosen:
        r = t.rows[pool[k]]
        scores = {
            g: None if np.isnan(v[k]) else round(float(v[k]), 3)
            for g, v in groups.items()
        }
        same, apart = words(t, i, int(pool[k]))
        matches.append(
            dict(
                rid=r["rid"],
                team=r["team"],
                name=teams[r["team"]],
                versus=teams[r["opponent"]],
                n=r["n"],
                date=r["date"],
                score=round(float(score[k]), 3),
                parts=scores,
                same=same,
                apart=apart,
                win=r["win"],
                plant=t.sites[t.plants[pool[k]]]
                if t.plants[pool[k]] >= 0 and t.sites
                else None,
                same_series=r["sid"] == me["sid"],
                agents=[
                    display(t.roster[a]) for a in np.flatnonzero(t.agents[pool[k]])
                ],
            )
        )
    return dict(**base, matches=matches, won=sum(m["win"] for m in matches))


@router.post("/similar")
def similar(search: Search) -> Row:
    return find(revision(), search)
