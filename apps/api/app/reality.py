"""Past match check. Scout a team using only earlier days, then open the real match."""

import math
from collections import defaultdict
from datetime import date, timedelta
from functools import lru_cache

from fastapi import APIRouter

from app.analytics import CAST, KILL, library, phase, query, revision
from app.grid import Row
from app.models import Game
from app.preparation import Scope, choose, scouted
from app.signature import RADIUS

router = APIRouter(prefix="/api/v1")
MATCHES = 5
HABITS = 3  # The report opens on three cards.
ROUNDS = 8  # Fewer rounds on that side say nothing either way.
IDLE = 1  # Leave out roles missing from this many of the latest series.
GAP = 0.1  # The same gap that decides whether a habit held up in the report.


def headline(findings: list[Row], idle: int = IDLE) -> list[Row]:
    """The cards a coach would have seen. Mirrors top() in brief.ts."""
    chosen: list[Row] = []
    for f in findings:
        if f["peer"]["label"] not in ("Signature", "Lean") or f["later"] == "Faded":
            continue
        if f["idle"] >= idle:
            continue
        key = (f["player"], f["side"], f["title"].split(" · ")[0])
        if all(
            key != (c["player"], c["side"], c["title"].split(" · ")[0]) for c in chosen
        ):
            chosen.append(f)
    return chosen[:HABITS]


def close(e: Row, spot: tuple[float, float]) -> bool:
    return (
        e["x"] is not None
        and e["y"] is not None
        and math.dist((e["x"], e["y"]), spot) <= RADIUS
    )


def observe(habits: list[Row], games: list[Game], team: str) -> list[Row]:
    """Count each habit in other rounds with the definitions the report used."""
    _, people, events = query(games, subject=team)
    byround: dict[str, list[Row]] = defaultdict(list)
    for e in events:
        byround[e["rid"]].append(e)
    results = []
    for f in habits:
        kind, title = f["kind"], f["title"]
        eligible, refs, marks = [], [], []
        for p in people:
            if (p["pid"], p["side"], p["agent"]) != (
                f["player"],
                f["side"],
                f["agent"],
            ):
                continue
            if kind == "Operator" and p["items"] is None:
                continue
            rid = p["rid"]
            eligible.append(rid)
            casts = [
                e for e in byround[rid] if e["kind"] == CAST and e["actor"] == p["pid"]
            ]
            found: list[Row] = []
            if kind == "Operator":
                if "operator" in p["items"]:
                    refs.append(rid)
                continue
            if kind == "Origin":
                found = [
                    e for e in casts if e["target"] == title and close(e, f["spot"])
                ]
            elif kind == "Timing":
                skill, band = title.rsplit(" · ", 1)
                found = [
                    e for e in casts if e["target"] == skill and phase(e["sec"]) == band
                ]
            elif kind == "Sequence":
                first = [e for e in casts if e["sec"] < 20][:2]
                if " → ".join(e["target"] for e in first) == title:
                    found = first
            else:
                kill = next((e for e in byround[rid] if e["kind"] == KILL), None)
                if kill and kill["actor"] == p["pid"] and close(kill, f["spot"]):
                    found = [kill]
            if found:
                refs.append(rid)
                marks += [e["eid"] for e in found]
        results.append(
            dict(
                hits=len(refs),
                total=len(eligible),
                refs=sorted(refs),
                eligible=sorted(eligible),
                events=marks,
            )
        )
    return results


def outcome(hits: int, total: int, peer: float) -> str:
    if not total:
        return "Did not play this role"
    if total < ROUNDS:
        return "Too few rounds"
    # One round could be a coincidence, whatever the percentage says.
    return "Seen again" if hits >= 2 and hits / total - peer >= GAP else "Not repeated"


@lru_cache(maxsize=40)
def check(version: int, params: str, sid: str) -> Row:
    s = Scope.model_validate_json(params).model_copy(
        update=dict(
            previous_start=None, previous_end=None, previous_event="", previous_patch=""
        )
    )
    games = library(version).games
    eligible = choose(games, s, s.opponent)
    sids = list(dict.fromkeys(g.sid for g in eligible))[:MATCHES]
    if not sids:
        return dict(matches=[], result=None)
    sid = sid or sids[0]
    played = [g for g in eligible if g.sid == sid]
    if not played:
        raise LookupError("Unknown match")
    day = min(g.date for g in played)
    # Nothing from the match day or later may reach the report, including other teams.
    before = s.model_copy(
        update=dict(until=date.fromisoformat(day) - timedelta(days=1))
    )
    earlier = [g for g in games if g.date < day]
    rival, _ = scouted(earlier, before)
    habits = headline(rival["findings"])
    counted = observe(habits, played, s.opponent)
    names = {p["id"]: p["name"] for p in rival["players"]}
    dates = sorted(r["date"] for r in rival["rounds"].values())
    return dict(
        matches=sids,
        result=dict(
            sid=sid,
            date=day,
            tournament=played[0].tournament,
            against=next(
                (n for t, n in played[0].teams.items() if t != s.opponent), "Unknown"
            ),
            games=len(played),
            series=len(rival["series"]),
            rounds=len(rival["rounds"]),
            first=dates[0] if dates else None,
            last=dates[-1] if dates else None,
            habits=[
                dict(
                    **now,
                    kind=f["kind"],
                    title=f["title"],
                    side=f["side"],
                    agent=f["agent"],
                    player=f["player"],
                    name=names[f["player"]],
                    location=f["location"],
                    before=dict(hits=f["hits"], total=f["total"]),
                    peer=f["peer"]["rate"],
                    outcome=outcome(now["hits"], now["total"], f["peer"]["rate"]),
                )
                for f, now in zip(habits, counted, strict=True)
            ],
        ),
    )


class Request(Scope):
    match: str = ""


@router.post("/preparation/check")
def past_match(body: Request) -> Row:
    """Report one earlier match. An empty match means the latest one."""
    scope = Scope.model_validate(body.model_dump(exclude={"match"}))
    return check(revision(), scope.model_dump_json(), body.match)
