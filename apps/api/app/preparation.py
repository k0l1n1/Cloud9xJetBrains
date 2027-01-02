"""Historical preparation. The unit of evidence is a round, grouped by series."""

import hashlib
import json
import math
import re
import tempfile
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import lru_cache
from statistics import median
from typing import Literal

import duckdb
import numpy as np
from fastapi import APIRouter, HTTPException
from numpy.typing import NDArray
from pydantic import BaseModel, Field, model_validator

from app.agents import ability, display, identity
from app.analytics import CAST, KILL, anchor, library, phase, query, revision
from app.config import STATE
from app.forecast import trained
from app.grid import Row
from app.models import ID, Game
from app.signature import (
    RADIUS,
    WEIGHT,
    category,
    compare,
    later,
    plan,
    respond,
    status,
    tried,
    verdict,
)

router = APIRouter(prefix="/api/v1")
VERSION = "prep-4.0"
# Saved reviews and drills refer to these IDs. Keep them stable across report versions.
IDENTITY = "prep-2.0"


class Scope(BaseModel):
    team: ID
    opponent: ID
    map: ID
    side: Literal["attacker", "defender", ""] = ""
    tournament: str = ""
    since: date | None = None
    until: date | None = None
    patch: str = ""
    player: str = ""
    agent: str = ""
    recent: int = Field(default=10, ge=0, le=30)
    minimum: int = Field(default=10, ge=3, le=100)
    previous_start: date | None = None
    previous_end: date | None = None
    previous_event: str = ""
    previous_patch: str = ""

    @model_validator(mode="after")
    def check_dates(self) -> "Scope":
        if self.team == self.opponent:
            raise ValueError("Select different teams")
        for start, end in [
            (self.since, self.until),
            (self.previous_start, self.previous_end),
        ]:
            if start and end and start > end:
                raise ValueError("Check date order")
        return self


DEFINITIONS = {
    "Early utility": "Rounds with a selected cast in [0,20) seconds / eligible rounds.",
    "Buy phase": "Rounds with a selected cast before freeze end / eligible rounds.",
    "Layered utility": "Rounds with at least two selected casts in [0,20) seconds / eligible rounds.",
    "Late utility": "Rounds with a selected cast at or after 60 seconds / eligible rounds including short rounds.",
    "Opening win": "First opposing kill credited to selection / opening duels involving selection.",
    "Operator": "Rounds holding an Operator at freeze end / rounds with complete selected inventories.",
    "Round win": "Rounds won by the team / eligible rounds.",
}
KINDS = ("Origin", "Sequence", "Opening", "Operator", "Timing")


def spoken(agent: str, skill: str) -> str:
    known = ability(agent, skill)
    name = str(known["name"]) if known else skill.replace("-", " ").title()
    return name.capitalize() if name.isupper() and name.isalpha() else name


def choose(
    games: list[Game], s: Scope, team: str, previous: bool = False
) -> list[Game]:
    event, patch, start, end = (
        (s.previous_event, s.previous_patch, s.previous_start, s.previous_end)
        if previous
        else (s.tournament, s.patch, s.since, s.until)
    )
    return [
        g
        for g in games
        if team in g.teams
        and g.map == s.map
        and (not event or g.tournament == event)
        and (not patch or g.patch == patch)
        and (not start or g.date >= str(start))
        and (not end or g.date <= str(end))
        and (
            team != s.opponent
            or any(
                p.team == team
                and (not s.player or p.pid == s.player)
                and (not s.agent or identity(p.agent) == identity(s.agent))
                for p in g.roster
            )
        )
    ]


def take(gs: list[Game], limit: int, skip: int = 0) -> list[Game]:
    if limit == 0:
        return gs
    keys = list(dict.fromkeys(g.sid for g in gs))[skip : skip + limit]
    return [g for g in gs if g.sid in keys]


@lru_cache(maxsize=64)
def draws(n: int) -> NDArray[np.int64]:
    """One fixed set of resamples per series count, so a repeated report is identical."""
    return np.random.default_rng(42).integers(n, size=(1000, n))


def stats(pool: dict[str, str], hits: set[str]) -> Row:
    """Series bootstrap of a ratio of sums. No interval for boundary samples."""
    counts = Counter(pool.values())
    yes = Counter(pool[r] for r in hits)
    ci = None
    if len(counts) >= 6 and 0 < len(hits) < len(pool):
        pairs = np.array([(yes[k], counts[k]) for k in sorted(counts)])
        samples = pairs[draws(len(pairs))].sum(axis=1)
        spread = np.quantile(samples[:, 0] / samples[:, 1], [0.025, 0.975])
        if spread[0] < spread[1]:
            ci = spread.tolist()
    return dict(
        hits=len(hits),
        total=len(pool),
        series=len(counts),
        rate=len(hits) / len(pool) if pool else None,
        ci=ci,
        refs=sorted(hits),
        eligible=list(pool),
    )


def evidence_label(summary: Row) -> str:
    if summary["total"] < 10:
        return "Limited evidence"
    if (
        summary["total"] < 30
        or not summary["ci"]
        or summary["ci"][1] - summary["ci"][0] > 0.3
    ):
        return "Exploratory"
    return "Narrower interval"


def screen(pool: dict[str, str], hits: dict[str, list[Row]], split: set[str]) -> Row:
    before = {r: k for r, k in pool.items() if k not in split}
    after = {r: k for r, k in pool.items() if k in split}
    return dict(
        discovery=stats(before, before.keys() & hits.keys()),
        validation=stats(after, after.keys() & hits.keys()),
    )


def exceptions(
    pool: dict[str, str], hits: dict[str, list[Row]], missing: set[str]
) -> list[str]:
    """Recorded non-hits only. An unlocated candidate cannot disprove a cell hit."""
    return [rid for rid in pool if rid not in hits and rid not in missing]


def nearby(events: list[Row], spot: tuple[float, float]) -> dict[str, list[Row]]:
    """Rounds with a located event inside the radius also used for other teams."""
    found: dict[str, list[Row]] = {}
    for e in events:
        if (e["x"] - spot[0]) ** 2 + (e["y"] - spot[1]) ** 2 <= RADIUS**2:
            found.setdefault(e["rid"], []).append(e)
    return found


def merged(findings: list[Row]) -> list[Row]:
    """Neighboring grid cells can describe one spot. Keep the highest ranked."""
    kept: list[Row] = []
    spots: dict[tuple[str, ...], list[tuple[float, float]]] = defaultdict(list)
    for f in findings:
        if f["spot"]:
            key = (f["kind"], f["side"], f["player"], f["agent"], f["title"])
            if any(math.dist(f["spot"], q) <= RADIUS for q in spots[key]):
                continue
            spots[key].append(f["spot"])
        kept.append(f)
    return kept


def sample(
    gs: list[Game],
    team: str,
    s: Scope,
    prior: bool = False,
    reference: Row | None = None,
    peers: list[tuple[Game, str]] | None = None,
) -> Row:
    games = {g.gid: g for g in gs}
    rs, people, events = query(gs, subject=team)
    roster: dict[str, dict[str, Row]] = defaultdict(dict)
    byround: dict[str, list[Row]] = defaultdict(list)
    for p in people:
        if s.side and p["side"] != s.side:
            continue
        if team == s.opponent and (
            (s.player and p["pid"] != s.player)
            or (s.agent and identity(p["agent"]) != identity(s.agent))
        ):
            continue
        roster[p["rid"]][p["pid"]] = p
    for e in events:
        byround[e["rid"]].append(e)
    pools: dict[tuple[str, ...], dict[str, str]] = defaultdict(dict)
    groups: dict[tuple[str, ...], dict[str, list[Row]]] = defaultdict(
        lambda: defaultdict(list)
    )
    samples: dict[str, dict[str, str]] = defaultdict(dict)
    positives: dict[str, set[str]] = defaultdict(set)
    rounds: dict[str, Row] = {}
    points: list[Row] = []
    players: dict[str, Row] = {}
    abilities: dict[str, list[str]] = defaultdict(list)
    weapons: Counter[str] = Counter()
    timing: Counter[str] = Counter()
    gaps: dict[tuple[str, ...], set[str]] = defaultdict(set)
    covered: Counter[tuple[str, ...]] = Counter()
    available: Counter[tuple[str, ...]] = Counter()
    picked: dict[str, set[str]] = defaultdict(set)
    located: dict[tuple[str, ...], list[Row]] = defaultdict(list)
    for r in rs:
        rid, gid, sid = r["rid"], r["gid"], r["sid"]
        persons = roster.get(rid)
        if not persons:
            continue
        side = next(iter(persons.values()))["side"]
        casts = [e for e in byround[rid] if e["kind"] == CAST and e["actor"] in persons]
        kills = [e for e in byround[rid] if e["kind"] == KILL]
        first = kills[0] if kills else None
        opener = None
        if first and (first["actor"] in persons or first["target"] in persons):
            opener = first["actor"] in persons
        known = all(p["items"] is not None for p in persons.values())
        owners = (
            [pid for pid, p in persons.items() if "operator" in (p["items"] or [])]
            if known
            else None
        )
        loadout = (
            sum(p["value"] for p in persons.values())
            if all(p["value"] is not None for p in persons.values())
            else None
        )
        win = r["winner"] == team
        rounds[rid] = dict(
            sid=sid,
            gid=gid,
            n=r["n"],
            date=games[gid].date,
            patch=games[gid].patch,
            side=side,
            win=win,
            owners=owners,
            loadout=loadout,
        )
        early = sum(0 <= e["sec"] < 20 for e in casts)
        flags = [
            early > 0,
            any(e["sec"] < 0 for e in casts),
            early >= 2,
            any(e["sec"] >= 60 for e in casts),
            opener,
            None if owners is None else bool(owners),
            win,
        ]
        for label, flag in zip(DEFINITIONS, flags, strict=True):
            if flag is not None:
                samples[label][rid] = sid
                if flag:
                    positives[label].add(rid)
        for pid, p in persons.items():
            agent = p["agent"]
            base = (side, pid, agent)
            pools[base][rid] = sid
            picked[agent].add(gid)
            player = players.setdefault(
                pid,
                dict(
                    id=pid,
                    name=p["name"],
                    rounds=0,
                    held=[],
                    known=0,
                    casts=0,
                    openings=[],
                    deaths=[],
                    operator_kills=[],
                ),
            )
            player["rounds"] += 1
            if p["items"] is not None:
                player["known"] += 1
                pools[(*base, "Operator")][rid] = sid
                if "operator" in p["items"]:
                    player["held"].append(rid)
                    groups[(*base, "Operator", "Freeze-end possession")][rid] = []
            seq = [e for e in casts if e["actor"] == pid and e["sec"] < 20][:2]
            if len(seq) == 2:
                groups[
                    (*base, "Sequence", seq[0]["target"] + " → " + seq[1]["target"])
                ][rid] = seq
        for e in casts + kills:
            if e["actor"] not in persons:
                if e is first and e["target"] in persons:
                    players[e["target"]]["deaths"].append(rid)
                continue
            pid = e["actor"]
            base = (side, pid, persons[pid]["agent"])
            is_cast = e["kind"] == CAST
            band = phase(e["sec"])
            if is_cast:
                players[pid]["casts"] += 1
                abilities[e["target"]].append(rid)
                timing[band] += 1
                available[(*base, e["target"])] += 1
                groups[(*base, "Timing", e["target"] + " · " + band)][rid].append(e)
            else:
                weapons[e["weapon"] or "unknown"] += 1
                if e["weapon"] == "operator":
                    players[pid]["operator_kills"].append(rid)
                if e is first:
                    players[pid]["openings"].append(rid)
                if e is not first and e["weapon"] != "operator":
                    continue
            points.append({**e, "opening": e is first, "agent": base[2]})
            if (is_cast or e is first) and (e["x"] is None or e["y"] is None):
                gaps[(*base, e["target"] if is_cast else "First kill")].add(rid)
            if e["x"] is not None and e["y"] is not None and (is_cast or e is first):
                kind = "Origin" if is_cast else "Opening"
                skill = e["target"] if is_cast else "First kill"
                covered[(*base, skill)] += 1
                cell = f"{math.floor(e['x'] / 500)},{math.floor(e['y'] / 500)}"
                groups[(*base, kind, skill, cell)][rid].append(e)
                located[(*base, kind, skill)].append(e)
            if e is first:
                available[(*base, "First kill")] += 1
    dna = []
    series = list(dict.fromkeys(r["sid"] for r in rounds.values()))
    for label, formula in DEFINITIONS.items():
        metric = stats(samples[label], positives[label])
        history = []
        for sid in series:
            ids = [rid for rid, k in samples[label].items() if k == sid]
            history.append(
                dict(
                    sid=sid,
                    hits=len(set(ids) & positives[label]),
                    total=len(ids),
                    refs=[i for i in ids if i in positives[label]],
                    eligible=ids,
                )
            )
        dna.append(
            dict(
                **metric,
                name=label,
                formula=formula,
                strength=evidence_label(metric),
                history=history,
            )
        )
    if prior:
        reference_counts = {key: len(h) for key, h in groups.items()}
    else:
        reference_counts = {}
    findings = []
    split = set(series[-max(1, len(series) // 3) :]) if len(series) >= 4 else set()
    family = sum(
        any(pool_sid not in split for pool_sid in (rounds[r]["sid"] for r in h))
        for h in groups.values()
    )
    for key, hits in groups.items():
        if prior or len(hits) < 3:
            continue
        side, pid, agent, kind, skill, *cell_key = key
        base = (side, pid, agent)
        pool = pools[(*base, "Operator") if kind == "Operator" else base]
        if len(pool) < s.minimum:
            continue
        windows = screen(pool, hits, split)
        discovery = windows["discovery"]
        if discovery["hits"] < 3:
            continue
        spot = None
        if cell_key:
            # The cell proposes a spot from earlier series. Every rate then uses one radius.
            marks = [(e["x"], e["y"]) for rid in discovery["refs"] for e in hits[rid]]
            spot = (
                sum(q[0] for q in marks) / len(marks),
                sum(q[1] for q in marks) / len(marks),
            )
            hits = nearby(located[(*base, kind, skill)], spot)
            windows = screen(pool, hits, split)
            discovery = windows["discovery"]
            if discovery["hits"] < 3:
                continue
        metric = stats(pool, set(hits))
        observations = [e for batch in hits.values() for e in batch]
        place = ""
        if cell_key:
            assert spot
            place = anchor(s.map, *spot)
        coverage = (
            covered[(*base, skill)] / available[(*base, skill)]
            if cell_key
            else len(pool) / len(pools[base])
        )
        # Rank using the discovery window only. Validation never gates inclusion.
        n = discovery["total"]
        rate = discovery["rate"]
        support = len({pool[i] for i in discovery["refs"]})
        last = max(series.index(pool[i]) for i in discovery["refs"])
        kindred = (
            kind.lower()
            if kind in ("Opening", "Operator")
            else category(re.split(" [·→] ", skill)[0])
        )
        score = (
            min(support / 3, 1)
            * (0.8 + 0.2 * (last + 1) / len(series))
            * (1.25 if kind in ("Opening", "Origin", "Operator") else 1)
            * WEIGHT.get(kindred, 1)
        )
        baseline = None
        if reference is not None:
            before_pool = reference["pool"].get(
                (*base, "Operator") if kind == "Operator" else base, {}
            )
            if before_pool:
                earlier = (
                    len(
                        nearby(reference["located"].get((*base, kind, skill), []), spot)
                    )
                    if spot
                    else reference["counts"].get(key, 0)
                )
                baseline = earlier / len(before_pool)
        # Quality of recorded spatial observations in discovery only.
        if cell_key:
            observed = [
                e
                for r in discovery["eligible"]
                for e in byround[r]
                if e["actor"] == pid
                and (
                    (kind == "Origin" and e["kind"] == CAST and e["target"] == skill)
                    or (
                        kind == "Opening"
                        and e["kind"] == KILL
                        and e
                        is next((j for j in byround[r] if j["kind"] == KILL), None)
                    )
                )
            ]
            quality = sum(
                e["x"] is not None and e["y"] is not None for e in observed
            ) / len(observed)
        else:
            quality = n / sum(k not in split for k in pools[base].values())
        score *= quality * (1 + abs(rate - baseline) if baseline is not None else 1)
        validation = windows["validation"]
        held = validation["series"]
        repeats = len({pool[r] for r in validation["refs"]})
        adjusted = (
            min(
                1.0,
                family
                * sum(math.comb(held, i) for i in range(repeats, held + 1))
                / 2**held,
            )
            if held >= 6
            else None
        )
        seconds = [e["sec"] for e in observations]
        findings.append(
            dict(
                **metric,
                **windows,
                exceptions=exceptions(
                    pool, hits, gaps.get((*base, skill), set()) if cell_key else set()
                ),
                baseline=baseline,
                adjusted=adjusted,
                repeats=repeats,
                pattern_id=hashlib.sha256(
                    json.dumps((IDENTITY, team, s.map, key)).encode()
                ).hexdigest()[:20],
                team_id=team,
                map=s.map,
                kind=kind,
                side=side,
                agent=agent,
                player=pid,
                title=skill,
                location=place,
                median=median(seconds) if seconds else None,
                distinct_games=len({rounds[r]["gid"] for r in hits}),
                distinct_series=len({pool[r] for r in hits}),
                idle=len(series) - 1 - max(map(series.index, pools[base].values())),
                wins=sum(rounds[r]["win"] for r in hits),
                coverage=coverage,
                events=[e["eid"] for e in observations],
                strength="Limited evidence"
                if metric["total"] < 10 or coverage < 0.9
                else "Exploratory",
                score=score,
                category=kindred,
                spot=spot,
                reason=f"{discovery['hits']}/{n} discovery rounds · {support} supporting series · last seen in series {last + 1} · {quality:.0%} complete",
            )
        )
    rates = compare(
        findings,
        [(g.gid, t) for g, t in peers or []],
        s.map,
        revision(),
        STATE,
    )
    for f, others in zip(findings, rates, strict=True):
        found = f["discovery"]
        f["peer"] = verdict(found["hits"], found["total"], others)
        f["later"] = later(f)
        f["status"] = status(f)
        edge = f["peer"]["edge"]
        # Without enough other teams, fall back to repetition at a reduced weight.
        f["score"] *= (
            0.25 * found["rate"] * math.sqrt(found["total"] / (found["total"] + 20))
            if edge is None
            else max(edge, 0.01)
        )
        skill = re.split(" [·→] ", f["title"])[0]
        f.update(
            plan(
                f,
                players[f["player"]]["name"],
                spoken(f["agent"], skill),
            )
        )
    findings.sort(key=lambda p: (-p["score"], p["pattern_id"]))
    findings = merged(findings)
    # Keep top-ranked results while giving uncommon categories space.
    reserved = {
        entry["pattern_id"]
        for kind in KINDS
        for entry in [f for f in findings if f["kind"] == kind][:5]
    }
    keep = set(reserved)
    for entry in findings:
        if len(keep) >= 80:
            break
        keep.add(entry["pattern_id"])
    findings = [f for f in findings if f["pattern_id"] in keep]
    costs = [
        r["loadout"]
        for r in rounds.values()
        if r["loadout"] is not None and r["owners"] is not None
    ]
    pivot = median(costs) if costs else None
    economy = []
    if pivot is not None:
        for low in (True, False):
            eligible = {
                i: r["sid"]
                for i, r in rounds.items()
                if r["owners"] is not None
                and r["loadout"] is not None
                and (r["loadout"] < pivot) == low
            }
            economy.append(
                stats(eligible, {i for i in eligible if rounds[i]["owners"]})
            )
    tools = []
    used: dict[tuple[str, ...], set[str]] = defaultdict(set)
    for key, hits in groups.items():
        if key[3] == "Timing":
            used[(*key[:3], key[4].rsplit(" · ", 1)[0])].update(hits)
    for (side, pid, agent, skill), refs in used.items():
        tools.append(
            dict(
                side=side,
                player=pid,
                name=players[pid]["name"],
                agent=display(agent),
                skill=spoken(agent, skill),
                category=category(skill),
                hits=len(refs),
                total=len(pools[(side, pid, agent)]),
                refs=sorted(refs),
            )
        )
    return dict(
        tools=tools,
        pool=dict(pools) if prior else {},
        located=dict(located) if prior else {},
        counts=reference_counts,
        team=team,
        dna=dna,
        rounds=rounds,
        series=series,
        players=sorted(players.values(), key=lambda p: -len(p["held"])),
        points=points,
        findings=findings[:80],
        screened=family,
        timing=timing,
        abilities=abilities,
        weapons=weapons,
        median=pivot,
        economy=economy,
        agents={k: len(v) for k, v in picked.items()},
        mapped=sum(covered[k] for k in covered if k[-1] != "First kill"),
        casts=sum(timing.values()),
    )


def compare_windows(before: Row, after: Row) -> Row:
    """Series-block permutation sensitivity test for a difference in pooled rates."""
    if min(before["total"], after["total"]) < 10:
        return dict(status="Insufficient", adjusted=None)
    delta = after["rate"] - before["rate"]
    blocks = [
        [(r["hits"], r["total"]) for r in m["history"] if r["total"]]
        for m in (before, after)
    ]
    if min(map(len, blocks)) < 6 or min(before["total"], after["total"]) < 30:
        return dict(status="Descriptive only", adjusted=None)
    arr = np.array(blocks[0] + blocks[1], dtype=float)
    rng = np.random.default_rng(71)
    order = rng.random((4999, len(arr))).argsort(axis=1)
    a = arr[order[:, : len(blocks[0])]].sum(axis=1)
    b = arr.sum(axis=0) - a
    extreme = int(
        np.sum(np.abs(a[:, 0] / a[:, 1] - b[:, 0] / b[:, 1]) >= abs(delta) - 1e-12)
    )
    adjusted = min(1.0, len(DEFINITIONS) * (extreme + 1) / 5000)
    return dict(
        status="Review shift" if adjusted < 0.05 else "Inconclusive", adjusted=adjusted
    )


def vulnerabilities(current: Row, past: Row, changes: list[Row]) -> list[Row]:
    """Screen losses, retaining the eligible rounds for independent review."""
    results = []
    for i in (4, 6):
        now, before = current["dna"][i], past["dna"][i]
        if (
            min(now["series"], before["series"]) < 3
            or min(now["total"], before["total"]) < 30
        ):
            continue
        drop = before["rate"] - now["rate"]
        if drop < 0.05:
            continue
        wins = set(now["refs"])
        refs = [r for r in now["eligible"] if r not in wins]
        if len(refs) != now["total"] - now["hits"] or not all(
            r in current["rounds"] for r in refs
        ):
            continue
        results.append(
            dict(
                index=i,
                refs=refs,
                drop=drop,
                confirmed=changes[i]["status"] == "Review shift",
            )
        )
    return results


def field(games: list[Game], s: Scope, subject: str) -> list[tuple[Game, str]]:
    """Every other team's recent history under the same map, date and event filters."""
    plain = s.model_copy(update=dict(player="", agent=""))
    teams = {t for g in games if g.map == s.map for t in g.teams} - {subject}
    return [
        (g, t) for t in sorted(teams) for g in take(choose(games, plain, t), s.recent)
    ]


def scouted(games: list[Game], s: Scope, explicit: bool = False) -> tuple[Row, Row]:
    """The opponent's recent sample, ranked against its own earlier window and other teams."""
    recent = choose(games, s, s.opponent)
    target = take(recent, s.recent)
    if explicit:
        old = take(choose(games, s, s.opponent, True), s.recent)
        if (
            target
            and old
            and (
                max(g.date for g in old) >= min(g.date for g in target)
                or {g.sid for g in target} & {g.sid for g in old}
            )
        ):
            raise HTTPException(
                422, "Use an earlier comparison period with no overlapping series."
            )
    else:
        old = take(recent, s.recent, s.recent) if s.recent else []
    past = sample(old, s.opponent, s, True)
    rival = sample(
        target, s.opponent, s, reference=past, peers=field(games, s, s.opponent)
    )
    for key in ("pool", "counts", "located"):
        past.pop(key)
    return rival, past


@lru_cache(maxsize=4)
def prepare(version: int, params: str) -> Row:
    s = Scope.model_validate_json(params)
    games = library(version).games
    explicit = any(
        (s.previous_start, s.previous_end, s.previous_event, s.previous_patch)
    )
    with ThreadPoolExecutor(1) as pool:
        # Both teams are independent, so the two histories are read at the same time.
        waiting = pool.submit(
            lambda: sample(
                take(choose(games, s, s.team), s.recent),
                s.team,
                s,
                peers=field(games, s, s.team),
            )
        )
        rival, past = scouted(games, s, explicit)
        ours = waiting.result()
    respond(rival["findings"], ours["tools"])
    respond(ours["findings"], rival["tools"])
    for profile in (rival, past, ours):
        profile.pop("tools")
    for profile in (rival, ours):
        profile.pop("located", None)
        tried(profile["findings"], profile["rounds"], STATE)
    changes = []
    for now, then in zip(rival["dna"], past["dna"], strict=True):
        changes.append(compare_windows(then, now))
    return dict(
        version=VERSION,
        ours=ours,
        rival=rival,
        past=past,
        changes=changes,
        vulnerabilities=vulnerabilities(rival, past, changes),
    )


@router.get("/data/forecast")
def forecast() -> Row:
    return trained(revision())


@router.post("/preparation")
def preparation(scope: Scope) -> Row:
    return prepare(revision(), scope.model_dump_json())


def percentile(value: float | None, population: list[float]) -> float | None:
    if value is None or len(population) < 5:
        return None
    return sum(
        (1 if x < value else 0.5 if x == value else 0) for x in population
    ) / len(population)


@lru_cache(maxsize=5)
def peers(version: int, params: str) -> list[Row]:
    s = Scope.model_validate_json(params)
    if s.player or s.agent:
        return []
    games = library(version).games
    teams = {t for g in games if g.map == s.map for t in g.teams}
    pairs = [
        (g.gid, t)
        for t in teams
        if t != s.opponent
        for g in take(choose(games, s, t), s.recent)
    ]
    if not pairs:
        return []
    gids = {p[0] for p in pairs}
    paths = {g.sid for g in games if g.gid in gids}
    with duckdb.connect(
        config={
            "threads": 2,
            "memory_limit": "256MB",
            "temp_directory": tempfile.gettempdir(),
        }
    ) as db:
        for table in ("events", "rounds", "roster"):
            db.read_parquet(
                [str(STATE / sid / (table + ".parquet")) for sid in sorted(paths)]
            ).create_view(table)
        db.execute(
            "create temp table selected as select unnest(?) gid,unnest(?) team",
            [[x[0] for x in pairs], [x[1] for x in pairs]],
        )
        data = db.execute(
            """with players as (
        select rid,team,sid,winner,if(count(items)=5,bool_or(list_contains(items,'operator')),null) held
        from roster join rounds using(rid) join selected using(gid,team)
        where (?='' or side=?) group by all),
        casts as (select rid,team,countif(sec>=0 and sec<20) early,countif(sec<0) buy,countif(sec>=60) late
        from events where kind='player-used-ability' group by all),
        firsts as (select rid,team first_team from events where kind='player-killed-player' qualify row_number() over(partition by rid order by stamp,seq,ordinal)=1)
        select team,avg((coalesce(early,0)>0)::int),avg((coalesce(buy,0)>0)::int),avg((coalesce(early,0)>=2)::int),avg((coalesce(late,0)>0)::int),
        if(count(first_team)>=30 and count(distinct sid) filter(where first_team is not null)>=3,avg((first_team=team)::int),null),if(count(held)>=30 and count(distinct sid) filter(where held is not null)>=3,avg((held)::int),null),avg((winner=team)::int)
        from players left join casts using(rid,team) left join firsts using(rid)
        group by team having count(*)>=30 and count(distinct sid)>=3""",
            [s.side, s.side],
        ).fetchall()
    metrics = prepare(version, params)["rival"]["dna"]
    result = []
    for i, m in enumerate(metrics, 1):
        pop = [r[i] for r in data if r[i] is not None]
        result.append(
            dict(
                n=len(pop),
                value=percentile(m["rate"], pop)
                if m["total"] >= 30 and m["series"] >= 3
                else None,
            )
        )
    return result


@router.post("/preparation/peers")
def cohort(scope: Scope) -> list[Row]:
    return peers(revision(), scope.model_dump_json())
