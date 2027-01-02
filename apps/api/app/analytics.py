import math
import os
import tempfile
from collections import Counter, defaultdict
from collections.abc import Iterable
from functools import lru_cache
from statistics import median

import duckdb

from app.agents import ability, display, identity
from app.config import STATE
from app.grid import Row
from app.ingestion import audits, summary
from app.maps import coefficients, inside, project, reference
from app.models import (
    Analysis,
    Catalog,
    Chain,
    Coverage,
    Event,
    Filters,
    Game,
    Metric,
    Pattern,
    Replay,
    Round,
    Snapshot,
    WeaponWindow,
)

CAST = "player-used-ability"
KILL = "player-killed-player"


def anchor(area: str, x: float, y: float) -> str:
    spec = reference(area)
    if not spec or not spec["sites"] or not inside(project(area, x, y)):
        return f"centered at ({x:.0f}, {y:.0f}) cm"
    site, (sx, sy) = min(
        spec["sites"].items(), key=lambda entry: math.dist(entry[1], (x, y))
    )
    distance = math.hypot(x - sx, y - sy) / 100
    if distance < 1:
        return f"centered near {site}"
    # All supported radar references project +Y right, +X up.
    bearing = round(math.atan2(y - sy, x - sx) / (math.pi / 4)) % 8
    direction = ("N", "NE", "E", "SE", "S", "SW", "W", "NW")[bearing]
    return f"centered {distance:.0f} m {direction} of {site}"


def revision() -> int:
    if not STATE.is_dir():
        return 0
    # The managed publisher replaces files atomically, changing the parent entry.
    if (STATE / ".managed").is_file():
        with os.scandir(STATE) as folders:
            return hash(
                (
                    STATE,
                    tuple(
                        sorted(
                            (p.name, p.stat().st_mtime_ns)
                            for p in folders
                            if p.name.isdigit() and p.is_dir()
                        )
                    ),
                )
            )
    # A non-newest partition can be removed or replaced as well.
    return hash(
        (
            STATE,
            tuple(
                sorted(
                    (p.parent.name, p.stat().st_mtime_ns)
                    for p in STATE.glob("[0-9]*/audit.json")
                )
            ),
        )
    )


@lru_cache(maxsize=1)
def library(version: int) -> Catalog:
    rows = audits(STATE)
    for a in rows:
        gs = a["games"]
        if (
            not gs
            or a["excluded"]
            or a["types"].get("team-won-series") != 1
            or a["types"].get("team-!won-series")
            or len(gs) != a["types"].get("series-ended-game")
        ):
            continue
        wins = Counter(g["winner"] for g in gs)
        leader, n = wins.most_common(1)[0]
        if n > len(gs) / 2 and all(leader in g["teams"] for g in gs):
            for g in gs:
                g["series_winner"] = leader
    return Catalog(
        games=sorted(
            [Game.model_validate(g) for a in rows for g in a["games"]],
            key=lambda g: g.date,
            reverse=True,
        ),
        coverage=Coverage.model_validate(summary(rows)),
    )


def matches(g: Game, f: Filters) -> bool:
    return (
        f.team in g.teams
        and (not f.opponent or f.opponent != f.team and f.opponent in g.teams)
        and (not f.tournament or g.tournament == f.tournament)
        and (not f.map or g.map == f.map)
        and (not f.patch or f.patch == g.patch)
        and (not f.since or g.date >= str(f.since))
        and (not f.until or g.date <= str(f.until))
    )


def rows(db: duckdb.DuckDBPyConnection, sql: str, params: list[str]) -> list[Row]:
    cursor = db.execute(sql, params)
    keys = [col[0] for col in cursor.description]
    return [dict(zip(keys, r, strict=True)) for r in cursor.fetchall()]


def query(
    games: list[Game], rid: str | None = None, *, subject: str | None = None
) -> tuple[list[Row], list[Row], list[Row]]:
    if not games:
        return [], [], []
    ids = [g.gid for g in games]
    where = "gid in (" + ",".join("?" for g in ids) + ")"
    with duckdb.connect(
        config={
            "threads": 2,
            "memory_limit": "256MB",
            "temp_directory": tempfile.gettempdir(),
        }
    ) as db:
        for table in ("rounds", "roster", "events"):
            db.read_parquet(
                [
                    str(STATE / s / f"{table}.parquet")
                    for s in sorted({g.sid for g in games})
                ]
            ).create_view(table)
        rs = rows(db, "select * from rounds where " + where + " order by start,n", ids)
        if rid:
            people = rows(db, "select * from roster where rid=?", [rid])
            ev = rows(
                db, "select * from events where rid=? order by stamp,seq,ordinal", [rid]
            )
        else:
            # Keep both sides of every duel for openings and trade attribution.
            # Only the selected roster and its own casts enter team analytics.
            if subject is None:
                raise ValueError("Team required for analysis")
            people = rows(
                db,
                "select rid,pid,team,name,agent,side,items,value from roster join rounds using(rid) where "
                + where
                + " and team=?",
                [*ids, subject],
            )
            ev = rows(
                db,
                "select rid,eid,sec,kind,actor,target,team,weapon,x,y,tx,ty,dx,dy,quality,stamp "
                "from events join rounds using(rid) where "
                + where
                + " and (kind=? or (kind=? and (team=? or team is null))) order by stamp,seq,ordinal",
                [*ids, KILL, CAST, subject],
            )
        return rs, people, ev


def replay(rid: str) -> Replay:
    g = next(
        (g for g in library(revision()).games if g.gid == rid.partition(".")[0]), None
    )
    if not g:
        raise LookupError("Unknown game")
    rs, players, ev = query([g], rid)
    if not players or not ev:
        raise LookupError("Unknown round")
    score = dict.fromkeys(g.teams, 0)
    for r in sorted(rs, key=lambda item: item["n"]):
        if r["rid"] == rid:
            break
        score[r["winner"]] += 1
    return Replay(
        rid=rid,
        game=g,
        players=[Snapshot.model_validate(p) for p in players],
        events=[Event.model_validate(e) for e in ev],
        score=score,
    )


def phase(sec: float) -> str:
    return "buy" if sec < 0 else "early" if sec < 20 else "mid" if sec < 60 else "late"


def within(sec: float, f: Filters) -> bool:
    return (
        (not f.phase or f.phase == phase(sec))
        and (f.start is None or sec >= f.start)
        and (f.stop is None or sec < f.stop)
    )


def metric(label: str, items: Iterable[tuple[str, bool | None]], desc: str) -> Metric:
    pool = {key: value for key, value in items if value is not None}
    refs = [k for k, v in pool.items() if v]
    return Metric(
        label=label, hits=len(refs), total=len(pool), refs=refs, definition=desc
    )


def clusters(
    points: list[Row], radius: int
) -> list[tuple[float, float, set[str], list[str]]]:
    """DBSCAN with three distinct rounds per core, using a spatial index."""
    if len(points) < 3:
        return []
    from scipy.spatial import cKDTree

    xy = [(p["x"], p["y"]) for p in points]
    tree = cKDTree(xy)
    used: set[int] = set()
    tested: set[int] = set()
    output = []
    for i in range(len(points)):
        if i in tested:
            continue
        todo = [i]
        members = set()
        while todo:
            j = todo.pop()
            if j in tested:
                continue
            tested.add(j)
            near = tree.query_ball_point(xy[j], radius)
            if len({points[k]["rid"] for k in near}) < 3:
                continue
            for k in near:
                if k not in used:
                    used.add(k)
                    members.add(k)
                    if k not in tested:
                        todo.append(k)
        if members:
            x = sum(xy[k][0] for k in members) / len(members)
            y = sum(xy[k][1] for k in members) / len(members)
            output.append(
                (
                    x,
                    y,
                    {points[k]["rid"] for k in members},
                    [points[k]["eid"] for k in sorted(members) if "eid" in points[k]],
                )
            )
    return output


def patterns(
    groups: dict[tuple[str, ...], list[Row]],
    pool: dict[tuple[str, ...], set[str]],
    games: dict[str, Game],
    radius: int,
) -> list[Pattern]:
    found = []
    for key, events in groups.items():
        area, side, pid, agent, skill = key
        eligible = pool[key if skill.startswith("Held ") else key[:4]]
        if len(eligible) < 3:
            continue
        name = events[0]["name"]
        dates = {r: games[r.partition(".")[0]].date for r in eligible}
        cutoff = max(dates.values())
        early = {r for r in eligible if dates[r] < cutoff}
        later = eligible - early
        buckets: list[tuple[float | None, float | None, set[str], list[str]]] = []
        if skill.startswith(("First ", "Opener ", "Held ")):
            buckets = [(None, None, {e["rid"] for e in events}, [])]
        else:
            buckets.extend(clusters(events, radius))
        previous = None
        for x, y, ids, event_ids in buckets:
            if len(ids) < 3:
                continue
            gids = {s.split(".")[0] for s in ids}
            repeated = x is not None
            check = None
            if len(early) >= 10 and len(later) >= 5 and len(early & ids) >= 3:
                if x is not None and y is not None:
                    # Fix a region using only earlier dates. The later date cannot enlarge it.
                    if previous is None:
                        previous = clusters(
                            [e for e in events if e["rid"] in early], radius
                        )
                    for cx, cy, _, _events in previous:
                        if (cx - x) ** 2 + (cy - y) ** 2 <= radius**2:
                            nearby = {
                                e["rid"]
                                for e in events
                                if (e["x"] - cx) ** 2 + (e["y"] - cy) ** 2 <= radius**2
                            }
                            check = f"Within {radius / 100:g} m of an earlier cluster center · {len(nearby & early)}/{len(early)} earlier, {len(nearby & later)}/{len(later)} on {cutoff}."
                            break
                else:
                    check = f"{len(ids & early)}/{len(early)} earlier, {len(ids & later)}/{len(later)} on {cutoff}."
            label = (
                f"{area.title()} · {side.title()} · {name} ({display(agent)}) · {skill.replace('-', ' ')}"
                + (
                    " · " + anchor(area, x, y)
                    if x is not None and y is not None
                    else ""
                )
            )
            advice = (
                "Review the engagement area before taking first contact."
                if skill.endswith(" kill")
                else "Check the cast origins before committing utility. Verify the landing in VOD."
                if repeated
                else "Review the timing and rehearse a delayed contact or alternate route."
            )
            found.append(
                Pattern(
                    label=label,
                    hits=len(ids),
                    total=len(eligible),
                    games=len(gids),
                    series=len({games[g].sid for g in gids}),
                    refs=sorted(ids),
                    advice=advice,
                    skill=skill,
                    event_ids=event_ids,
                    player=pid,
                    later=check,
                    x=x,
                    y=y,
                )
            )

    # Rank by the lower Wilson bound, not an asserted probability of future play.
    def rank(p: Pattern) -> float:
        n = p.total
        q = p.hits / n
        z = 1.96
        return float(
            (q + z * z / (2 * n) - z * (q * (1 - q) / n + z * z / (4 * n * n)) ** 0.5)
            / (1 + z * z / n)
        )

    return sorted(found, key=rank, reverse=True)[:60]


def analyze(f: Filters) -> Analysis:
    return compute(revision(), f.model_dump_json())


def trades(events: list[Row], team: dict[str, Row], f: Filters) -> list[bool]:
    duels = [e for e in events if e["kind"] == KILL]
    return [
        any(
            0 <= revenge["stamp"] - death["stamp"] <= f.trade * 1000
            and revenge["target"] == death["actor"]
            and revenge["actor"] != death["target"]
            and revenge["team"] == f.team
            for revenge in duels[i + 1 :]
        )
        for i, death in enumerate(duels)
        if death["target"] in team and within(death["sec"], f)
    ]


def tactical_details(
    rounds: list[Round],
    games: dict[str, Game],
    events: dict[str, list[Row]],
    f: Filters,
) -> tuple[list[Chain], list[WeaponWindow], list[list[str]]]:
    """Use the ordered stream before display clipping. One earliest pair per round."""
    leads: dict[tuple[str, ...], set[str]] = defaultdict(set)
    pairs: dict[tuple[str, ...], dict[str, float]] = defaultdict(dict)
    shots: dict[tuple[str, ...], list[tuple[Row, bool]]] = defaultdict(list)
    players = {
        gid: {p.pid: p.agent for p in g.roster if p.team == f.team}
        for gid, g in games.items()
    }
    series = {r.rid: games[r.gid].sid for r in rounds}
    for r in rounds:
        roster = players[r.gid]
        area = games[r.gid].map
        recent: list[Row] = []
        first = True
        seen = set()
        for e in events[r.rid]:
            if e["eid"] in seen:
                continue
            seen.add(e["eid"])
            opening = first and e["kind"] == KILL
            if opening:
                first = False
            pid = e["actor"]
            sec = e["sec"]
            if (
                pid not in roster
                or e["team"] not in (None, f.team)
                or not within(sec, f)
            ):
                continue
            agent = roster[pid]
            selected = (not f.player or f.player == pid) and (
                not f.agent or identity(f.agent) == identity(agent)
            )
            if e["kind"] == KILL and selected and e["weapon"] == f.weapon:
                band = (
                    "buy"
                    if sec < 0
                    else "0–20s"
                    if sec < 20
                    else "20–40s"
                    if sec < 40
                    else "40–60s"
                    if sec < 60
                    else "60s+"
                )
                shots[area, r.side, pid, agent, band].append((e, opening))
            if e["kind"] != CAST or not e["target"]:
                continue
            recent = [v for v in recent if sec - v["sec"] <= 5]
            for v in recent:
                if v["actor"] == pid or sec <= v["sec"] or (sec < 0) != (v["sec"] < 0):
                    continue
                key: tuple[str, ...] = (
                    area,
                    r.side,
                    roster[v["actor"]],
                    v["target"],
                    agent,
                    e["target"],
                )
                pairs[key].setdefault(r.rid, sec - v["sec"])
            if selected and (not f.ability or f.ability == e["target"]):
                leads[area, r.side, agent, e["target"]].add(r.rid)
                recent.append(e)
    indices: dict[tuple[str, ...], int] = {}
    chains = []
    for key, hits in pairs.items():
        if len(hits) < 2:
            continue
        area, side, a, b, c, d = key
        chains.append(
            Chain(
                area=area,
                side=side,
                lead_agent=a,
                lead=b,
                follow_agent=c,
                follow=d,
                delay=median(hits.values()),
                refs=sorted(hits),
                pool=indices.setdefault(key[:4], len(indices)),
                series=len({series[rid] for rid in hits}),
            )
        )
    windows = []
    for (area, side, pid, agent, band), rows_ in shots.items():
        cells: dict[tuple[int, int], set[str]] = defaultdict(set)
        located = 0
        for e, _ in rows_:
            x, y = e["x"], e["y"]
            if (
                x is not None
                and y is not None
                and math.isfinite(x)
                and math.isfinite(y)
            ):
                located += 1
                cells[math.floor(x / 500), math.floor(y / 500)].add(e["rid"])
        region = ""
        refs: list[str] = []
        if cells:
            cell = max(cells, key=lambda k: len(cells[k]))
            if len(cells[cell]) >= 2:
                region = anchor(area, 500 * cell[0] + 250, 500 * cell[1] + 250)
                refs = sorted(cells[cell])
        windows.append(
            WeaponWindow(
                area=area,
                side=side,
                player=pid,
                agent=agent,
                band=band,
                refs=sorted({e["rid"] for e, _ in rows_}),
                kills=len(rows_),
                openings=sum(o for _, o in rows_),
                located=located,
                region=region,
                region_refs=refs,
            )
        )
    return (
        sorted(chains, key=lambda c: -len(c.refs)),
        sorted(windows, key=lambda v: -v.kills),
        [sorted(leads[k]) for k in indices],
    )


@lru_cache(maxsize=6)
def compute(version: int, params: str) -> Analysis:
    f = Filters.model_validate_json(params)
    games = {g.gid: g for g in library(version).games if matches(g, f)}
    rs, players, events = query(list(games.values()), subject=f.team)
    roster: dict[str, list[Row]] = defaultdict(list)
    byround: dict[str, list[Row]] = defaultdict(list)
    for p in players:
        if (
            p["team"] == f.team
            and (not f.player or p["pid"] == f.player)
            and (not f.agent or identity(f.agent) == identity(p["agent"]))
        ):
            roster[p["rid"]].append(p)
    # Resolve the ability's agent from the observed catalogue outside the time filter.
    skills: dict[str, set[str]] = defaultdict(set)
    for e in events:
        byround[e["rid"]].append(e)
        if e["kind"] == CAST:
            for p in roster[e["rid"]]:
                if p["pid"] == e["actor"]:
                    skills[e["target"]].add(p["agent"])
    rounds = []
    weapons: Counter[str] = Counter()
    timing: Counter[str] = Counter()
    points: list[Event] = []
    groups: dict[tuple[str, ...], list[Row]] = defaultdict(list)
    pool: dict[tuple[str, ...], set[str]] = defaultdict(set)
    cast_count = 0
    matched = 0
    first_kills: dict[str, Row] = {}
    trade_outcomes: list[tuple[str, bool]] = []
    for row in rs:
        rid = row["rid"]
        g = games[row["gid"]]
        team = {p["pid"]: p for p in roster[rid]}
        if not team or (f.number and row["n"] != f.number):
            continue
        if f.ability and not any(
            p["agent"] in skills[f.ability] for p in team.values()
        ):
            continue
        side = next(iter(team.values()))["side"]
        if f.side and f.side != side:
            continue
        known = all(p["items"] is not None for p in team.values())
        trade_outcomes.extend(
            (rid, outcome) for outcome in trades(byround[rid], team, f)
        )
        owners = (
            [pid for pid, p in team.items() if f.weapon in p["items"]]
            if known
            else None
        )
        eco = (
            sum(p["value"] for p in team.values())
            if all(p["value"] is not None for p in team.values())
            else None
        )
        casts = 0
        kills = 0
        opening = None
        first = True
        sequence: dict[str, list[str]] = defaultdict(list)
        for pid, p in team.items():
            k = (g.map, side, pid, p["agent"])
            pool[k].add(rid)
            if known:
                held_key = (*k, "Held " + f.weapon)
                pool[held_key].add(rid)
                if owners and pid in owners:
                    groups[held_key].append(dict(rid=rid, name=p["name"]))
        for e in byround[rid]:
            mine = e["actor"] in team
            if e["kind"] == KILL and first:
                first = False
                if within(e["sec"], f) and (mine or e["target"] in team):
                    first_kills[rid] = e
                    opening = mine
                    pid = e["actor"] if mine else e["target"]
                    p = team[pid]
                    groups[
                        (
                            g.map,
                            side,
                            pid,
                            p["agent"],
                            "Opener won" if mine else "Opener lost",
                        )
                    ].append(dict(rid=rid, name=p["name"]))
            if not mine or not within(e["sec"], f):
                continue
            pid = e["actor"]
            p = team[pid]
            key = (g.map, side, pid, p["agent"])
            if e["kind"] == CAST:
                if f.ability and f.ability != e["target"]:
                    continue
                casts += 1
                cast_count += 1
                timing[phase(e["sec"])] += 1
                if e["sec"] < 20:
                    sequence[pid].append(e["target"])
                if e["x"] is not None:
                    matched += 1
                    groups[(*key, e["target"])].append({**e, "name": p["name"]})
            else:
                weapons[e["weapon"] or "unknown"] += 1
                if e["weapon"] != f.weapon:
                    continue
                kills += 1
                if e["x"] is not None:
                    groups[(*key, f.weapon + " kill")].append({**e, "name": p["name"]})
            if len(points) <= 30000:
                points.append(Event.model_validate(e))
        for pid, seq in sequence.items():
            if len(seq) >= 2:
                p = team[pid]
                groups[
                    (g.map, side, pid, p["agent"], "First " + " → ".join(seq[:2]))
                ].append(dict(rid=rid, name=p["name"]))
        rounds.append(
            Round(
                rid=rid,
                gid=g.gid,
                n=row["n"],
                side=side,
                win=row["winner"] == f.team,
                opening=opening,
                owners=owners,
                casts=casts,
                kills=kills,
                economy=eco,
            )
        )
    unique = {r.gid: r.rid for r in rounds}
    representatives = {
        games[g].sid: (games[g].series_winner, rid)
        for g, rid in unique.items()
        if games[g].series_winner
    }
    series_metric = metric(
        "Series wins",
        ((rid, winner == f.team) for winner, rid in representatives.values()),
        "Won series / represented complete series with one winner and no game exclusions",
    )
    picks: dict[str, set[str]] = defaultdict(set)
    # An agent filter must not condition its own pick denominator.
    pick_games = unique
    if f.agent or f.ability:
        eligible = {
            p["rid"]
            for p in players
            if p["team"] == f.team
            and (not f.side or p["side"] == f.side)
            and (not f.player or p["pid"] == f.player)
        }
        pick_games = {
            r["gid"]: r["rid"]
            for r in rs
            if r["rid"] in eligible and (not f.number or r["n"] == f.number)
        }
    for gid in pick_games:
        for player in games[gid].roster:
            if (
                player.team == f.team
                and (not f.player or player.pid == f.player)
                and player.agent
            ):
                picks[identity(player.agent)].add(gid)
    agent_metrics = [
        metric(
            display(agent),
            ((rid, gid in picks[agent]) for gid, rid in pick_games.items()),
            "Maps picking this agent / eligible team or player maps before agent and ability filters",
        )
        for agent in sorted(picks, key=lambda k: (-len(picks[k]), k))
    ]
    metrics = [
        metric(
            "Map win rate",
            ((rid, games[gid].winner == f.team) for gid, rid in unique.items()),
            "Maps won / completed maps represented",
        ),
        metric(
            "Round win rate",
            ((r.rid, r.win) for r in rounds),
            "Rounds won / completed rounds",
        ),
        metric(
            "Opening duels",
            ((r.rid, r.opening) for r in rounds),
            "First kills / first enemy duels involving selection",
        ),
        metric(
            f.weapon.title() + " presence",
            ((r.rid, bool(r.owners) if r.owners is not None else None) for r in rounds),
            "Held at freeze end / complete inventory snapshots",
        ),
        metric(
            "Attack",
            ((r.rid, r.win) for r in rounds if r.side == "attacker"),
            "Attack rounds won / attack rounds",
        ),
        metric(
            "Defense",
            ((r.rid, r.win) for r in rounds if r.side == "defender"),
            "Defense rounds won / defense rounds",
        ),
        metric(
            "Utility frequency",
            ((r.rid, r.casts > 0) for r in rounds),
            "Rounds with casts / eligible rounds",
        ),
        metric(
            "With " + f.weapon,
            ((r.rid, r.win) for r in rounds if r.owners),
            "Rounds won / rounds holding at freeze end",
        ),
        metric(
            "Without " + f.weapon,
            ((r.rid, r.win) for r in rounds if r.owners == []),
            "Rounds won / covered rounds without at freeze end",
        ),
        Metric(
            label=f"Trade rate · {f.trade}s",
            hits=sum(outcome for _, outcome in trade_outcomes),
            total=len(trade_outcomes),
            refs=list(dict.fromkeys(rid for rid, outcome in trade_outcomes if outcome)),
            definition="Traded deaths / opposing kills on the selection. One link per supporting round.",
        ),
    ]
    findings = patterns(groups, pool, games, f.radius)
    covered = [r for r in rounds if r.owners is not None]
    holders = [r for r in covered if r.owners]
    previous_round = {(r.gid, r.n): r for r in covered}
    continuity = []
    for r in covered:
        before = previous_round.get((r.gid, r.n - 1))
        if before and before.owners:
            continuity.append(
                (r.rid, bool(set(before.owners).intersection(r.owners or [])))
            )
    weapon_metrics = [
        metric(
            "Attack presence",
            ((r.rid, bool(r.owners)) for r in covered if r.side == "attacker"),
            "Attacking rounds with possession / covered attacking rounds",
        ),
        metric(
            "Defense presence",
            ((r.rid, bool(r.owners)) for r in covered if r.side == "defender"),
            "Defending rounds with possession / covered defending rounds",
        ),
        metric(
            "Opening weapon kill",
            (
                (r.rid, r.opening and first_kills[r.rid]["weapon"] == f.weapon)
                for r in rounds
                if r.rid in first_kills and first_kills[r.rid]["weapon"]
            ),
            "Opening kills with this weapon / selected opening duels with known weapon",
        ),
        metric(
            "Holder died first",
            (
                (r.rid, first_kills[r.rid]["target"] in (r.owners or []))
                for r in holders
                if r.rid in first_kills
            ),
            "Freeze-end holder was the opening victim / possession rounds with a qualifying opening duel",
        ),
        metric(
            "Same holder next round",
            continuity,
            "Adjacent covered rounds in the same game with a returning holder / adjacent covered pairs following possession",
        ),
    ]
    values = sorted(r.economy for r in covered if r.economy is not None)
    if values:
        pivot = median(values)
        for low in (True, False):
            weapon_metrics.append(
                metric(
                    f"Loadout {'<' if low else '≥'} {pivot:,.1f}",
                    (
                        (r.rid, bool(r.owners))
                        for r in covered
                        if r.economy is not None and (r.economy < pivot) == low
                    ),
                    "Possession rounds / eligible rounds in this freeze-end loadout band",
                )
            )
    lines = [
        f"{m.label} · {m.hits}/{m.total} ({m.hits / m.total:.1%})"
        if m.total
        else m.label + " · insufficient evidence"
        for m in metrics
    ]
    lines.append(
        f"{matched} of {cast_count} casts have usable origins. Positions are interpolated. Landings and purchases are unavailable."
    )
    chains, windows, lead_rounds = tactical_details(rounds, games, byround, f)
    return Analysis(
        chains=chains,
        lead_rounds=lead_rounds,
        windows=windows,
        series_metric=series_metric,
        agent_metrics=agent_metrics,
        rounds=rounds,
        metrics=metrics,
        weapon_metrics=weapon_metrics,
        patterns=findings,
        points=points[:30000],
        clipped=len(points) > 30000,
        abilities=sorted(k for k in skills if skills[k]),
        weapons=dict(weapons.most_common()),
        timings=dict(timing),
        matched=matched,
        cast_count=cast_count,
        summary=lines,
    )


@lru_cache(maxsize=1)
def map_health(version: int) -> list[Row]:
    games = library(version).games
    if not games:
        return []
    with duckdb.connect(
        config={
            "threads": 2,
            "memory_limit": "512MB",
            "temp_directory": tempfile.gettempdir(),
        }
    ) as db:
        db.execute(
            "create table frames(gid varchar, slug varchar, a double,b double,c double,d double)"
        )
        db.executemany(
            "insert into frames values (?,?,?,?,?,?)",
            [(g.gid, g.map, *(coefficients(g.map) or (None,) * 4)) for g in games],
        )
        for table in ("events", "roster", "rounds"):
            db.read_parquet(
                [
                    str(STATE / sid / f"{table}.parquet")
                    for sid in sorted({g.sid for g in games})
                ]
            ).create_view(table)
        return rows(
            db,
            """
  with obs as (
    select rid,kind,x,y from events where kind in ('player-used-ability','player-killed-player')
    union all select rid,'freeze',x,y from roster
  ), joined as (
    select slug,rid,kind,isfinite(x) and isfinite(y) as located,
           a*y+b as u,c*x+d as v
    from frames join rounds using(gid) left join obs using(rid)
  )
  select slug,count(distinct rid) as rounds,
   countif(kind='player-used-ability') as casts,
   countif(kind='player-used-ability' and located) as origins,
   countif(kind='freeze' and located) as positions,
   countif(kind='player-killed-player' and located) as kills,
   countif(located) as located,
   countif(located and (u<0 or u>=1 or v<0 or v>=1)) as outside
  from joined group by slug order by slug
  """,
            [],
        )


@lru_cache(maxsize=1)
def agent_health(version: int) -> list[Row]:
    games = library(version).games
    if not games:
        return []
    with duckdb.connect(
        config={
            "threads": 2,
            "memory_limit": "512MB",
            "temp_directory": tempfile.gettempdir(),
        }
    ) as db:
        db.execute("create table eligible(gid varchar primary key)")
        db.executemany("insert into eligible values (?)", [(g.gid,) for g in games])
        for table in ("rounds", "roster", "events"):
            db.read_parquet(
                [
                    str(STATE / sid / f"{table}.parquet")
                    for sid in sorted({g.sid for g in games})
                ]
            ).create_view(table)
        results = rows(
            db,
            """
        with players as (select agent,gid,rid,pid,team from eligible join rounds using(gid) join roster using(rid)),
        appearances as (select agent,count(distinct gid) games,count(distinct (gid,team,pid)) appearances,
        count(distinct rid) rounds from players group by agent),
        casts as (select agent,target,count(*) casts,count(*) filter(where isfinite(x) and isfinite(y)) origins,
        list(distinct slot order by slot) filter(where slot is not null) slots
        from players p join events e on e.rid=p.rid and e.actor=p.pid and e.team=p.team
        where kind='player-used-ability' group by agent,target)
        select * from appearances left join casts using(agent) order by agent,target
        """,
            [],
        )
    out: dict[str, Row] = {}
    for r in results:
        a = r["agent"]
        item = out.setdefault(
            a,
            dict(
                agent=a,
                games=r["games"],
                appearances=r["appearances"],
                rounds=r["rounds"],
                abilities=[],
            ),
        )
        if r["target"] is not None:
            item["abilities"].append(
                dict(
                    target=r["target"],
                    casts=r["casts"],
                    origins=r["origins"],
                    slots=r["slots"] or [],
                    mapped=ability(a, r["target"]) is not None,
                )
            )
    return list(out.values())
