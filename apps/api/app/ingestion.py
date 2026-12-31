"""Resumable import at series boundaries with final-score reconciliation."""

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

import duckdb
import orjson

from app.config import DATA, STATE
from app.grid import (
    PartialFreeze,
    Row,
    cast_info,
    checked,
    envelopes,
    index,
    inventory,
    merge,
    point,
    records,
    undo,
    utc,
)

VERSION = "6"


def catalog(root: Path) -> dict[str, Row]:
    series: dict[str, Row] = {
        s["series_id"]: dict(s, games={}) for s in index(root, "val/series")
    }
    for g in index(root, "meta/games"):
        if (
            g["session_valid"] == "True"
            and g["finished"] == "True"
            and g["series_id"] in series
        ):
            series[g["series_id"]]["games"][g["game_id"]] = dict(g, roster={})
    for p in index(root, "meta/rosters"):
        game = series.get(p["series_id"], {}).get("games", {}).get(p["game_id"])
        if (
            game
            and game["session"] == p["session"]
            and p["participation_status"] == "active"
        ):
            game["roster"][p["player_id"]] = p
    return series


def snapshots(game: Row, rid: str, meta: Row) -> list[Row]:
    out = []
    for team in game["teams"]:
        for p in team["players"]:
            info = meta["roster"].get(p["id"])
            if not info or team["id"] != info["team_id"]:
                continue
            x, y = point(p.get("position"))
            out.append(
                dict(
                    rid=rid,
                    pid=p["id"],
                    team=team["id"],
                    side=team["side"],
                    name=info["player_name"],
                    agent=info["character_name"],
                    items=inventory(p),
                    money=p.get("money"),
                    value=p.get("loadoutValue"),
                    x=x,
                    y=y,
                )
            )
    return out


def normalize(
    meta: Row, feed: Path, supp: Path | None
) -> tuple[dict[str, list[Row]], Row]:
    try:
        return _normalize(meta, feed, supp, True)
    except (PartialFreeze, ValueError, TypeError):
        return _normalize(meta, feed, supp, False)


def _normalize(
    meta: Row, feed: Path, supp: Path | None, projected: bool
) -> tuple[dict[str, list[Row]], Row]:
    sid = meta["series_id"]
    casts: dict[str, Row] = {}
    audit: Row = {
        "sid": sid,
        "types": Counter(),
        "duplicates": 0,
        "reversals": 0,
        "excluded": [],
        "reasons": {},
        "projected": projected,
        "supplement": supp is not None,
        "outside_feed": 0,
        "games": [],
    }
    if supp:
        for s in records(supp):
            if s.get("series_id") != sid:
                raise ValueError("Supplement series mismatch")
            if not s["in_grid"]:
                audit["outside_feed"] += 1
                continue
            if not s["grid_event_id"] or s["grid_event_id"] in casts:
                raise ValueError("Invalid cast ID")
            casts[s["grid_event_id"]] = s
    state: Row = {}
    current: Row = {}
    seen: set[tuple[int, str]] = set()
    rounds: dict[str, Row] = {}
    active = ""
    previous = 0
    excluded = set()
    for session, env in envelopes(feed, sid, projected):
        if session != previous:
            previous = session
            state = {}
            current = {}
            active = ""
        raw = env["occurredAt"]
        stamp = utc(raw)
        for pos, e in enumerate(env["events"]):
            kind = e["type"]
            a, b = e["actor"], e["target"]
            if (
                kind != f"{a['type']}-{e['action']}-{b['type']}"
                or not isinstance(e.get("id"), str)
                or not isinstance(e.get("includesFullState"), bool)
            ):
                raise ValueError("Invalid event schema")
            key = (session, e["id"])
            if key in seen:
                audit["duplicates"] += 1
                continue
            seen.add(key)
            audit["types"][kind] += 1
            if kind in ("grid-started-feed", "grid-ended-feed"):
                continue
            state = (
                e["seriesState"]
                if e["includesFullState"]
                else merge(state, e.get("seriesState", {}))
            )
            if kind == "series-started-game":
                active = b["id"]
                current = {}
            if kind == "series-!started-game":
                audit["reversals"] += 1
                excluded.add(b["id"])
                audit["reasons"][b["id"]] = "game rollback"
                state["games"] = [
                    g for g in state.get("games", []) if g["id"] != b["id"]
                ]
                active = ""
                current = {}
                continue
            if kind == "game-started-round":
                active = a["id"]
                n = int(b["state"]["sequenceNumber"])
                rid = f"{active}.{n}"
                if rid in rounds:
                    excluded.add(active)
                current = rounds[rid] = dict(
                    rid=rid,
                    gid=active,
                    sid=sid,
                    session=session,
                    n=n,
                    start=stamp,
                    events=[],
                    roster=[],
                    winner=None,
                    freeze=None,
                    end=None,
                )
            if kind == "game-!ended-round":
                # Reopen a completed round before applying dependent corrections.
                number = b.get("state", {}).get("sequenceNumber")
                closed = next(
                    (
                        r
                        for r in reversed(rounds.values())
                        if r["gid"] == a["id"]
                        and r["session"] == session
                        and r["end"]
                        and (number is None or r["n"] == number)
                    ),
                    None,
                )
                if not closed:
                    excluded.add(a["id"])
                    continue
                current = closed
                active = current["gid"]
                current["end"] = None
            if not current or kind in (
                "game-!set-gameClock",
                "game-!started-gameClock",
            ):
                continue
            game = meta["games"].get(active)
            if not game or int(game["session"]) != session:
                continue
            if e["action"].startswith("!"):
                audit["reversals"] += 1
                if kind == "game-!started-round":
                    rounds.pop(current["rid"], None)
                    current = {}
                    continue
                if not undo(
                    current["events"], kind.replace("-!", "-"), a["id"], b["id"]
                ):
                    excluded.add(active)
                if kind == "team-!won-round":
                    current["winner"] = None
                if kind == "round-!ended-freezetime":
                    current["freeze"] = None
                    current["roster"] = []
                continue
            if kind == "round-ended-freezetime":
                g = next(g for g in state["games"] if g["id"] == active)
                current.update(
                    freeze=stamp,
                    roster=snapshots(g, current["rid"], game),
                    bounds=g["map"]["bounds"],
                )
            if kind == "team-won-round":
                current["winner"] = a["id"]
            if kind == "game-ended-round":
                current["end"] = stamp
            if not kind.startswith(
                (
                    "player-",
                    "round-",
                    "game-started-round",
                    "game-ended-round",
                    "team-won-round",
                    "team-completed-",
                )
            ):
                continue
            x, y = point(a.get("state", {}).get("game", {}).get("position"))
            tx, ty = point(b.get("state", {}).get("game", {}).get("position"))
            delta = a.get("stateDelta", {}).get("game", {}).get("weaponKills", {})
            weapons = [w for w, v in delta.items() if v == 1]
            event = dict(
                eid=e["id"],
                rid=current["rid"],
                kind=kind,
                actor=a["id"],
                target=b["id"],
                team=a.get("state", {}).get("teamId"),
                raw=raw,
                stamp=stamp,
                seq=env["sequenceNumber"],
                ordinal=pos,
                weapon=weapons[0] if len(weapons) == 1 else None,
                x=x,
                y=y,
                tx=tx,
                ty=ty,
                dx=None,
                dy=None,
                quality=None,
            )
            if kind == "player-used-ability":
                event.update(x=None, y=None)
                event.update(cast_info(casts.get(e["id"]), e, active, raw))
            current["events"].append(event)
            if kind == "game-ended-round":
                current = {}
    out: dict[str, list[Row]] = {"rounds": [], "roster": [], "events": []}
    for gid, m in meta["games"].items():
        rs = [
            r
            for r in rounds.values()
            if r["gid"] == gid and str(r["session"]) == m["session"]
        ]
        counts = Counter(r["winner"] for r in rs)
        scores = {m[f"team{i}_id"]: int(m[f"team{i}_score"]) for i in [1, 2]}
        if (
            gid in excluded
            or (sid in {"2890334", "2890361"} and m.get("game_number") == "1")
            or not rs
            or any(counts[k] != v for k, v in scores.items())
            or any(
                not r["end"]
                or not r["winner"]
                or not r["freeze"]
                or r["winner"] not in scores
                or not r["start"] <= r["freeze"] <= r["end"]
                or len({p["pid"] for p in r["roster"]}) != 10
                or Counter(p["team"] for p in r["roster"]) != {k: 5 for k in scores}
                or r["n"] != i + 1
                for i, r in enumerate(rs)
            )
        ):
            audit["reasons"].setdefault(
                gid,
                "unresolved correction or repeated round"
                if gid in excluded
                else "documented merged map"
                if sid in {"2890334", "2890361"} and m.get("game_number") == "1"
                else "no rounds"
                if not rs
                else "score mismatch"
                if any(counts[k] != v for k, v in scores.items())
                else "incomplete round, roster or timeline",
            )
            audit["excluded"].append(gid)
            continue
        first = rs[0]
        teams = {m[f"team{i}_id"]: m[f"team{i}_name"] for i in [1, 2]}
        audit["games"].append(
            dict(
                gid=gid,
                sid=sid,
                teams=teams,
                scores=scores,
                map=m["map"],
                patch=m["patch"],
                date=m["started_at"][:10],
                tournament=meta["event"],
                winner=m["winner_team_id"],
                bounds=first["bounds"],
                roster=[
                    {k: p[k] for k in ("name", "pid", "team", "agent")}
                    for p in first["roster"]
                ],
            )
        )
        for r in rs:
            events = r.pop("events")
            r.pop("bounds")
            out["rounds"].append(r)
            out["roster"].extend(r.pop("roster"))
            for ev in events:
                ev["sec"] = round((ev["stamp"] - r["freeze"]) / 1000, 3)
                out["events"].append(ev)
    audit["excluded"] = sorted(set(audit["excluded"]) | excluded)
    audit["rounds"] = len(out["rounds"])
    audit["events"] = len(out["events"])
    audit["quality"] = Counter(
        e["quality"] for e in out["events"] if e["kind"] == "player-used-ability"
    )
    audit["kill_weapons"] = Counter(
        "known" if e["weapon"] else "unknown"
        for e in out["events"]
        if e["kind"] == "player-killed-player"
    )
    audit["inventory_missing"] = sum(p["items"] is None for p in out["roster"])
    return out, audit


SCHEMA = {
    "rounds": "rid gid sid session:int n:int start:bigint freeze:bigint end:bigint winner",
    "roster": "rid pid name team agent side items:varchar[] money:int value:int x:double y:double",
    "events": "rid eid kind actor target team raw stamp:bigint seq:int ordinal:int weapon x:double y:double tx:double ty:double dx:double dy:double quality sec:double slot charges:int vx:double vy:double vz:double z:double dz:double",
}


def publish(tables: dict[str, list[Row]], audit: Row, dest: Path) -> None:
    dest.mkdir(exist_ok=True, parents=True)
    with (
        tempfile.TemporaryDirectory(dir=dest) as tmp,
        duckdb.connect(
            config={
                "threads": 1,
                "memory_limit": "192MB",
                "temp_directory": tempfile.gettempdir(),
            }
        ) as db,
    ):
        for name, rows in tables.items():
            if not rows:
                continue
            source = Path(tmp) / "rows.ndjson"
            with source.open("wb") as f:
                for row in rows:
                    f.write(orjson.dumps(row) + b"\n")
            cols = {
                c.split(":")[0]: (c.split(":")[1] if ":" in c else "varchar")
                for c in SCHEMA[name].split()
            }
            db.read_json(
                str(source), columns=cols, format="newline_delimited"
            ).write_parquet(str(Path(tmp) / f"{name}.parquet"), compression="zstd")
        (Path(tmp) / "audit.json").write_bytes(orjson.dumps(audit))
        # Readers must never discover partially replaced tables via an old marker.
        (dest / "audit.json").unlink(missing_ok=True)
        for name in [*(f"{k}.parquet" for k in tables), "audit.json"]:
            file = Path(tmp) / name
            if file.exists():
                os.replace(file, dest / name)
            else:
                (dest / name).unlink(missing_ok=True)


def ingest(
    meta: Row, root: Path = DATA, state: Path = STATE, inspect: bool = False
) -> Row:
    sid = meta["series_id"]
    if not re.fullmatch(r"\d+", sid):
        raise ValueError("Invalid series ID")
    feed = checked(root, meta["file"])
    supplement = (
        checked(root, meta["ability_supplement"])
        if meta["ability_supplement"]
        else None
    )
    if supplement and not supplement.is_file():
        supplement = None
    h = hashlib.sha256(orjson.dumps(meta) + VERSION.encode())
    for path in [feed, supplement]:
        if path:
            with path.open("rb") as f:
                while buf := f.read(65536):
                    h.update(buf)
    dest = state / sid
    marker = dest / "audit.json"
    if not inspect and marker.is_file():
        prior: Row = orjson.loads(marker.read_bytes())
        if prior.get("digest") == h.hexdigest() and (
            not prior["rounds"] or all((dest / f"{k}.parquet").exists() for k in SCHEMA)
        ):
            return prior
    tables, audit = normalize(meta, feed, supplement)
    audit["digest"] = h.hexdigest()
    audit["version"] = VERSION
    if not inspect:
        publish(tables, audit, dest)
    return audit


def audits(state: Path = STATE) -> list[Row]:
    return [
        orjson.loads(f.read_bytes())
        for f in sorted(state.glob("[0-9]*/audit.json"))
        if f.parent.name.isdigit()
    ]


def validate(state: Path = STATE, selected: list[Row] | None = None) -> Row:
    data = audits(state) if selected is None else selected
    with duckdb.connect(
        config={
            "threads": 1,
            "memory_limit": "192MB",
            "temp_directory": tempfile.gettempdir(),
        }
    ) as db:
        for a in data:
            if not a["rounds"]:
                continue
            for table in SCHEMA:
                db.read_parquet(str(state / a["sid"] / f"{table}.parquet")).create_view(
                    table, replace=True
                )
            check = db.execute(
                """select (select count(distinct rid) from rounds), (select count(distinct eid) from events), (select count(distinct (rid,pid)) from roster), (select count(*) from events anti join rounds using(rid)),
                (select count(*) from roster anti join rounds using(rid)),
                (select count(*) from rounds), (select count(*) from events), (select count(*) from roster),
                (select count(*) from (select rid from roster group by rid having count(*)<>10))"""
            ).fetchall()[0]
            if check != (
                a["rounds"],
                a["events"],
                10 * a["rounds"],
                0,
                0,
                a["rounds"],
                a["events"],
                10 * a["rounds"],
                0,
            ):
                raise ValueError(f"Validation failed for {a['sid']}")
    return summary(data)


def summary(data: list[Row]) -> Row:
    quality: Counter[str] = Counter()
    types: Counter[str] = Counter()
    for a in data:
        quality.update(a["quality"])
        types.update(a["types"])
    return dict(
        series=sum(bool(a["games"]) for a in data),
        games=sum(len(a["games"]) for a in data),
        excluded=sum(len(a["excluded"]) for a in data),
        rounds=sum(a["rounds"] for a in data),
        events=sum(a["events"] for a in data),
        inventory_missing=sum(a["inventory_missing"] for a in data),
        quality=quality,
        types=types,
    )


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["inspect", "import", "validate", "status"])
    mode = p.add_mutually_exclusive_group()
    mode.add_argument("--series", nargs="+")
    mode.add_argument("--all", action="store_true")
    mode.add_argument("--available", action="store_true")
    args = p.parse_args()
    if args.command in ("status", "validate"):
        print(
            json.dumps(
                validate() if args.command == "validate" else summary(audits()),
                indent=2,
            )
        )
        return
    if not (args.series or args.all or args.available):
        p.error("Specify --series ID, --available or --all")
    entries = catalog(DATA)
    ids = args.series or [
        s for s, r in entries.items() if args.all or checked(DATA, r["file"]).is_file()
    ]
    errors = 0
    for i, sid in enumerate(ids, 1):
        try:
            result = ingest(entries[sid], inspect=args.command == "inspect")
            print(
                f"[{i}/{len(ids)}] {sid}",
                json.dumps({k: v for k, v in result.items() if k != "games"})
                if args.command == "inspect"
                else (result["rounds"], result["quality"]),
                flush=True,
            )
        except Exception as exc:
            errors += 1
            print(f"{sid}: {type(exc).__name__}: {exc}", file=sys.stderr, flush=True)
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
