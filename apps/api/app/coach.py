import logging
import os
import re
import sqlite3
import uuid
from contextlib import closing
from datetime import UTC, datetime
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, ValidationError

from app.agents import display, identity
from app.analytics import analyze, library, replay, revision
from app.config import STATE
from app.models import Answer, Ask, Draft, Filters, Game, Note, Report

router = APIRouter(prefix="/api/v1")


def connection() -> sqlite3.Connection:
    STATE.mkdir(exist_ok=True, parents=True)
    db = sqlite3.connect(STATE / "coaching.sqlite")
    db.execute(
        "CREATE TABLE IF NOT EXISTS docs (kind TEXT, key TEXT, body TEXT NOT NULL, PRIMARY KEY(kind,key))"
    )
    return db


def save(kind: str, key: str, value: BaseModel) -> None:
    with closing(connection()) as db, db:
        db.execute(
            "INSERT OR REPLACE INTO docs VALUES(?,?,?)",
            (kind, key, value.model_dump_json()),
        )


def read(kind: str, key: str) -> str:
    with closing(connection()) as db:
        row = db.execute(
            "SELECT body FROM docs WHERE kind=? AND key=?", (kind, key)
        ).fetchone()
        if not row:
            raise LookupError(key)
        return str(row[0])


@router.get("/reports")
def history(
    limit: int = Query(50, ge=1, le=100), offset: int = Query(0, ge=0)
) -> list[Report]:
    with closing(connection()) as db:
        return [
            Report.model_validate_json(r[0])
            for r in db.execute(
                "SELECT body FROM docs WHERE kind='report' ORDER BY rowid DESC LIMIT ? OFFSET ?",
                (limit, offset),
            )
        ]


@router.get("/reports/{key}")
def report(key: uuid.UUID) -> Report:
    return Report.model_validate_json(read("report", str(key)))


def scope(games: list[Game], f: Filters, rounds: int) -> str:
    players = {
        p.name
        for g in games
        for p in g.roster
        if p.team == f.team and p.pid == f.player
    }
    agents = {
        p.agent
        for g in games
        for p in g.roster
        if p.team == f.team
        and (not f.player or f.player == p.pid)
        and (not f.agent or identity(f.agent) == identity(p.agent))
        and p.agent
    }
    who = ", ".join(sorted(players)) if f.player else games[0].teams[f.team]
    parts = [
        who,
        ", ".join(sorted(display(a) for a in agents))
        if f.player or f.agent
        else "All agents",
        ", ".join(sorted({g.tournament for g in games})),
        f"{games[-1].date} to {games[0].date}",
        ", ".join(sorted({g.map.title() for g in games})),
        f"{len(games)} {'map' if len(games) == 1 else 'maps'}",
        f"{rounds} eligible rounds",
    ]
    return " · ".join(parts)


@router.post("/reports", status_code=201)
def create(d: Draft) -> Report:
    f = d.filters
    a = analyze(f)
    if not a.rounds:
        raise HTTPException(422, "No eligible rounds")
    ids = {r.gid for r in a.rounds}
    games = [g for g in library(revision()).games if g.gid in ids]
    team = games[0].teams[f.team]
    opp = ", ".join(
        sorted({n for g in games for t, n in g.teams.items() if t != f.team})
    )
    lines = [
        f"{team} vs {opp}",
        scope(games, f, len(a.rounds)),
        *a.summary,
    ]
    people = {p.pid: p.name for g in games for p in g.roster}
    from collections import Counter

    for pid, count in Counter(o for r in a.rounds for o in r.owners or []).most_common(
        3
    ):
        lines.append(
            f"{people[pid]} held the {f.weapon} at freeze end in {count} rounds."
        )
    refs = []
    for p in a.patterns[:4]:
        lines.append(
            f"{p.label} · {p.hits}/{p.total} eligible rounds across {p.games} {'map' if p.games == 1 else 'maps'}. {p.later or ''} {p.advice}"
        )
        refs.extend(p.refs[:2])
    refs = list(dict.fromkeys(refs + a.metrics[3].refs[:2] + [a.rounds[-1].rid]))[:10]
    lines.append(
        "Method · Distinct completed rounds. Opening duel uses the first opposing kill. Clusters require three rounds. Review small samples in VOD before changing your strategy."
    )
    result = Report(
        **d.model_dump(),
        id=str(uuid.uuid4()),
        created=datetime.now(UTC).isoformat(),
        refs=refs,
        lines=lines,
    )
    save("report", result.id, result)
    return result


@router.patch("/reports/{key}")
def edit(key: uuid.UUID, n: Note) -> Report:
    r = report(key)
    r.notes = n.text
    save("report", r.id, r)
    return r


@router.delete("/reports/{key}")
def delete(key: uuid.UUID) -> dict[str, bool]:
    with closing(connection()) as db, db:
        return {
            "deleted": db.execute(
                "DELETE FROM docs WHERE kind='report' AND key=?", (str(key),)
            ).rowcount
            > 0
        }


@router.get("/notes")
def notes() -> dict[str, Note]:
    with closing(connection()) as db:
        return {
            k: Note.model_validate_json(v)
            for k, v in db.execute("SELECT key,body FROM docs WHERE kind='note'")
        }


@router.put("/notes/{rid}")
def note(rid: str, n: Note) -> Note:
    replay(rid)
    save("note", rid, n)
    return n


class Intent(BaseModel):
    topic: Literal["weapon", "utility", "pattern", "opening", "trend"]


def routing(question: str) -> tuple[str, str]:
    model = os.getenv("STRATOS_MODEL")
    if model:
        try:
            res = httpx.post(
                "http://127.0.0.1:11434/v1/chat/completions",
                json={
                    "model": model,
                    "messages": [
                        {
                            "role": "system",
                            "content": "Return JSON with a single topic from weapon, opening, utility, trend, pattern.",
                        },
                        {"role": "user", "content": question},
                    ],
                    "response_format": {"type": "json_object"},
                    "temperature": 0,
                },
                headers={
                    "Authorization": "Bearer " + os.getenv("STRATOS_KEY", "local")
                },
                timeout=5,
                trust_env=False,
            )
            res.raise_for_status()
            return Intent.model_validate_json(
                res.json()["choices"][0]["message"]["content"]
            ).topic, "Local model · verified metrics"
        except (
            httpx.HTTPError,
            ValueError,
            KeyError,
            IndexError,
            TypeError,
            ValidationError,
        ):
            logging.warning('{"event":"local_model_unavailable"}')
    for k, pattern in [
        ("weapon", "operator|sniper|odin|weapon"),
        ("trend", "recent|change|trend"),
        ("opening", "duel|opening|first kill"),
        ("utility", "util|recon|cast|trap|cypher|killjoy|vyse|smoke|ability"),
    ]:
        if re.search(pattern, question, re.I):
            return k, "Rules · model unavailable" if model else "Rules"
    return "pattern", "Rules · model unavailable" if model else "Rules"


@router.post("/assistant/query")
def ask(data: Ask) -> Answer:
    q = data.question.casefold()
    games = library(revision()).games

    def mentioned(s: str) -> bool:
        return bool(
            re.search(
                r"(?<!\w)" + re.escape(s.casefold().replace("-", " ")) + r"(?!\w)", q
            )
        )

    f = data.filters.model_copy()
    names = {p.pid: p.name for g in games for p in g.roster if p.team == f.team}
    f.map = next((g.map for g in games if mentioned(g.map)), f.map)
    f.agent = next(
        (
            p.agent
            for g in games
            for p in g.roster
            if mentioned(p.agent) or mentioned(identity(p.agent))
        ),
        f.agent,
    )
    if "defen" in q:
        f.side = "defender"
    if "attack" in q:
        f.side = "attacker"
    for phase in ("early", "mid", "late", "buy"):
        if mentioned(phase):
            f.phase = phase
            break
    if "odin" in q:
        f.weapon = "odin"
    if "operator" in q:
        f.weapon = "operator"
    ids = [pid for pid, name in names.items() if len(name) > 1 and mentioned(name)]
    if len(ids) == 1:
        f.player = ids[0]
    a = analyze(f)
    skill = next((s for s in a.abilities if mentioned(s)), None)
    if skill:
        f.ability = skill
        a = analyze(f)
    topic, mode = routing(q)
    if skill and topic == "pattern":
        topic = "utility"
    refs: list[str] = []
    answer = "Insufficient evidence for that selection. Try a wider map or date range."
    others = {
        name
        for g in games
        for tid, name in g.teams.items()
        if tid not in (f.team, f.opponent) and mentioned(name)
    }
    if others:
        answer = "Select the requested team and opponent in the filters before asking about this matchup."
    elif len(ids) >= 2:
        lines = []
        for pid in ids[:2]:
            sample = analyze(f.model_copy(update={"player": pid}))
            lines.append(names[pid] + " · " + sample.summary[2])
            refs.extend(sample.metrics[2].refs[:3])
        answer = " / ".join(lines)
    elif a.rounds:
        if topic == "weapon":
            from collections import Counter

            owners = Counter(pid for r in a.rounds for pid in r.owners or [])
            answer = (
                a.summary[3]
                + ". "
                + ", ".join(
                    f"{names[pid]} held it in {n} rounds"
                    for pid, n in owners.most_common(3)
                )
                + ". Freeze-end inventory only. Purchase and active-hand status are unknown."
            )
            refs = a.metrics[3].refs
        elif topic == "opening":
            answer = (
                a.summary[2]
                + ". The denominator includes opening duels involving the selection."
            )
            refs = a.metrics[2].refs
        elif topic == "trend":
            last = a.rounds[-1].gid
            recent = [r for r in a.rounds if r.gid == last]
            older = [r for r in a.rounds if r.gid != last]
            if older:
                answer = f"Latest map · {sum(r.casts for r in recent) / len(recent):.2f} casts per round ({len(recent)} rounds). Earlier maps · {sum(r.casts for r in older) / len(older):.2f} ({len(older)} rounds). Composition and map mix can change this rate."
                refs = [r.rid for r in recent]
        else:
            pool = [
                p
                for p in a.patterns
                if topic != "utility"
                or p.x is not None
                and not p.skill.endswith(" kill")
            ]
            if pool:
                p = pool[0]
                refs = p.refs
                answer = f"{p.label} in {p.hits}/{p.total} eligible rounds across {p.games} {'map' if p.games == 1 else 'maps'}. {p.advice}"
            elif topic == "utility":
                answer = a.summary[6] + ". " + a.summary[-1]
                refs = a.metrics[6].refs
        if refs and len(refs) < 10:
            answer += " Small sample. Check individual rounds."
    if refs and a.rounds:
        game_ids = {r.gid for r in a.rounds}
        answer += " " + scope([g for g in games if g.gid in game_ids], f, len(a.rounds))
        if topic in ("utility", "pattern", "trend") and a.summary[-1] not in answer:
            answer += " " + a.summary[-1]
    measures = []
    step = "Check the filters and widen the historical sample."
    if refs and len(ids) < 2:
        measures = [
            a.metrics[i]
            for i in {"weapon": (3, 7, 8), "opening": (2, 9), "trend": (6, 1)}.get(
                topic, (6, 2, 3)
            )
        ]
        step = {
            "weapon": "Compare first contact with the freeze-end holder in replay.",
            "opening": "Review opening deaths and rehearse trade spacing.",
            "trend": "Compare two non-overlapping series windows in Strategy evolution.",
        }.get(
            topic,
            "Compare two supporting rounds, then rehearse an alternative opening.",
        )
    return Answer(
        measures=measures,
        next_action=step,
        limitations="Historical selection only. Cast origins are interpolated. Weapon purchases and future behavior are unknown.",
        text=answer,
        refs=list(dict.fromkeys(refs))[:12],
        mode=mode,
        filters=f,
    )
