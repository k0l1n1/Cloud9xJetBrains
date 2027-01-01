"""Private release gate. Check all partitions, relationships, coverage and baseline."""

import hashlib
import json
import os
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path

import duckdb
from acquire import CHECK, HOME, PIN, SOURCE, write
from pipeline import DEST, intact, read
from source_check import stream

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.grid import Row, index
from app.ingestion import SCHEMA, audits, catalog, summary
from app.maps import inside, references
from app.maps import project as project_world


def require(condition: bool, name: str) -> None:
    if not condition:
        raise ValueError(name)


def compare(db: duckdb.DuckDBPyConnection, baseline: Path) -> None:
    old = audits(baseline)
    require(len(old) > 0, "Baseline missing")
    for a in old:
        new = read(DEST / a["sid"] / "audit.json")
        for key in ("games", "rounds", "events", "quality", "excluded", "kill_weapons"):
            require(a[key] == new[key], "Baseline drift in " + key + " " + a["sid"])
    for i in range(0, len(old), 8):
        for table in SCHEMA:
            for tag, folder in [("prior", baseline), ("fresh", DEST)]:
                db.read_parquet(
                    [
                        str(folder / a["sid"] / (table + ".parquet"))
                        for a in old[i : i + 8]
                        if a["games"]
                    ]
                ).create_view(tag, replace=True)
            diff = (
                db.execute(
                    "select count(*) from (from prior except all select columns(*) from fresh)"
                ).fetchall()
                if table != "events"
                else db.execute(
                    "select count(*) from (from prior except all select * exclude(slot,charges,vx,vy,vz,z,dz) from fresh)"
                ).fetchall()
            )
            require(diff[0][0] == 0, "Baseline row mismatch " + table)
    print("Baseline unchanged", len(old), flush=True)


def inspect_data() -> Row:
    rows = audits(DEST)
    meta = catalog(SOURCE)
    ids = {a["sid"] for a in rows}
    require(ids == set(meta), "Incomplete input manifest")
    games = [g for a in rows for g in a["games"]]
    require(len(games) == len({g["gid"] for g in games}), "Duplicate game ID")
    raw = summary(rows)
    skipped: Counter[str] = Counter()
    masks = {
        m: (
            HOME / "temp" / (references()[m]["minimap"]["sha256"] + ".alpha")
        ).read_bytes()
        for m in references()
        if (HOME / "temp" / (references()[m]["minimap"]["sha256"] + ".alpha")).exists()
    }
    spatial: Counter[str] = Counter()

    def project(g: Row, x: float | None, y: float | None, category: str) -> str:
        area = g["map"]
        spec = references().get(area)
        if x is None or y is None:
            return "missing"
        if not spec:
            return "fallback"
        a, b, c, d = spec["transform"]
        require(a > 0 and c < 0 and abs(a + c) < 1e-7, "Radar orientation")
        pair = project_world(area, x, y)
        if pair is None or not inside(pair):
            return "outside"
        u, v = pair
        if area in masks:
            opacity = masks[area][
                min(1023, int(v * 1024)) * 1024 + min(1023, int(u * 1024))
            ]
            spatial[category + ("/ink" if opacity else "/transparent")] += 1
        return "inside"

    for a in rows:
        sid = a["sid"]
        checkpoint = read(CHECK / "series" / (sid + ".json"))
        require(
            checkpoint.get("revision") == PIN
            and checkpoint.get("status") in ("excluded", "verified")
            and intact(sid, checkpoint),
            "Checkpoint " + sid,
        )
        for role in ("file", "ability_supplement"):
            path = meta[sid][role]
            if path:
                require(
                    hashlib.sha256((SOURCE / path).read_bytes()).hexdigest()
                    == checkpoint[role]["sha256"],
                    "Source changed " + sid,
                )
        official = meta[sid]["games"]
        require(
            set(official) <= {g["gid"] for g in a["games"]} | set(a["excluded"]),
            "Missing official map",
        )
        for g in a["games"]:
            m = official[g["gid"]]
            require(
                m["session_valid"] == "True"
                and m["winner_team_id"] == max(g["scores"], key=g["scores"].get),
                "Winner mismatch " + sid,
            )
        if not a["games"]:
            skipped["invalid session" if not official else "no reconciled map"] += 1
    raw["excluded_series"] = dict(skipped)
    raw["official"] = len(meta)
    raw["all_tournaments"] = len({m["event"] for m in meta.values()})
    raw["tournaments"] = len({g["tournament"] for g in games})
    raw["teams"] = len({t for g in games for t in g["teams"]})
    raw["players"] = len({p["pid"] for g in games for p in g["roster"]})
    raw["maps"] = Counter(g["map"] for g in games)
    raw["reasons"] = Counter(v for a in rows for v in a["reasons"].values())
    decisions: dict[str, Row] = {
        a["sid"]: {
            "series": "accepted"
            if a["games"]
            else "no valid finished session"
            if not meta[a["sid"]]["games"]
            else "all official maps excluded",
            "games": {
                gid: a["reasons"].get(gid, "no valid finished session")
                for gid in a["excluded"]
            },
            "invalid_sessions": [],
        }
        for a in rows
    }
    for entry in index(SOURCE, "meta/games"):
        if entry["session_valid"] != "True":
            decisions[entry["series_id"]]["invalid_sessions"].append(
                (entry["session"], entry["game_id"])
            )
    write(HOME / "validation" / "decisions.json", decisions)
    raw["invalid_maps"] = sum(
        m["session_valid"] != "True" for m in index(SOURCE, "meta/games")
    )
    raw["excluded_official"] = sum(
        len(set(a["excluded"]).intersection(meta[a["sid"]]["games"])) for a in rows
    )
    raw["official_reasons"] = Counter(
        a["reasons"][gid]
        for a in rows
        for gid in a["excluded"]
        if gid in meta[a["sid"]]["games"]
    )
    raw["all_games"] = sum(1 for _ in index(SOURCE, "meta/games"))
    raw["inputs"] = sum(p.stat().st_size for p in SOURCE.rglob("*") if p.is_file())
    raw["bytes"] = sum(p.stat().st_size for p in DEST.rglob("*") if p.is_file())
    raw["casts"] = sum(raw["quality"].values())
    raw["unlinked"] = sum(a["outside_feed"] for a in rows)
    raw["supplements"] = sum(a["supplement"] for a in rows)
    raw["duplicates"] = sum(a["duplicates"] for a in rows)
    raw["reversals"] = sum(a["reversals"] for a in rows)
    raw["weapon"] = sum((Counter(a["kill_weapons"]) for a in rows), Counter())
    raw["known_game_ids"] = len({g["gid"] for g in games})
    coverage: dict[str, dict[str, Counter[str]]] = {
        k: defaultdict(Counter)
        for k in ("tournament", "team", "map", "player", "agent", "date")
    }
    info = {g["gid"]: g for g in games}
    projections: Counter[str] = Counter()
    (HOME / "temp").mkdir(parents=True, exist_ok=True)
    with (
        tempfile.TemporaryDirectory(dir=HOME / "temp") as directory,
        duckdb.connect(
            config={"threads": 1, "memory_limit": "256MB", "temp_directory": directory}
        ) as db,
    ):
        scratch = Path(directory)
        if os.getenv("STRATOS_BASELINE"):
            compare(db, Path(os.environ["STRATOS_BASELINE"]))
        paths = sorted(a["sid"] for a in rows if a["games"])
        total = 0
        supplements: Counter[str] = Counter()
        for area in references():
            for x, y in references()[area]["sites"].values():
                require(
                    project({"map": area}, x, y, "site") == "inside", "Site reference"
                )
        for i in range(0, len(paths), 18):
            for table in SCHEMA:
                db.read_parquet(
                    [str(DEST / s / (table + ".parquet")) for s in paths[i : i + 18]]
                ).create_view(table, replace=True)
            errors = db.execute("""select
                (select count(*) from events e left join roster p on e.rid=p.rid and e.actor=p.pid
                   where kind like 'player-%' and (p.pid is null or p.team is distinct from e.team)),
                (select count(*) from events e anti join roster p on e.rid=p.rid and e.target=p.pid
                   where kind='player-killed-player'),
                (select count(*) from events join rounds using(rid)
                   where stamp<start or stamp>"end" or abs(sec-(stamp-"freeze")/1000)>0.0001),
                (select count(*) from events where kind='player-used-ability' and ((quality='ok')!=(x is not null) or quality is null)),
                (select count(*) from (select rid,team from roster group by rid,team having count(*)<>5))
                """).fetchall()[0]
            require(not any(errors), f"Relations {i} {errors}")
            total += db.execute("select count(*) from events").fetchall()[0][0]
            for gid, team, pid, agent, n, h in db.execute(
                """select gid,p.team,p.pid,p.agent,count(*),count(e.x) from events e join roster p on e.rid=p.rid and e.actor=p.pid join rounds r on r.rid=e.rid where e.kind='player-used-ability' group by all"""
            ).fetchall():
                g = info[gid]
                for dim, key in zip(
                    coverage,
                    (g["tournament"], team, g["map"], pid, agent, g["date"]),
                    strict=True,
                ):
                    coverage[dim][key].update(casts=n, mapped=h)
            for sid in paths[i : i + 18]:
                file = meta[sid]["ability_supplement"]
                casts = (
                    {e["grid_event_id"]: e for e in stream(file) if e["in_grid"]}
                    if file
                    else {}
                )
                for (
                    eid,
                    gid,
                    who,
                    skill,
                    stamp,
                    quality,
                    slot,
                    charges,
                    x,
                    y,
                    z,
                    dx,
                    dy,
                    dz,
                    vx,
                    vy,
                    vz,
                ) in db.execute(
                    """select eid,gid,actor,target,raw,quality,slot,charges,e.x,e.y,e.z,dx,dy,dz,vx,vy,vz from events e join rounds using(rid) where sid=? and kind='player-used-ability'""",
                    [sid],
                ).fetchall():
                    e = casts.pop(eid, None)
                    if e is None:
                        require(quality == "unmatched", "Missing supplement")
                        supplements["unmatched"] += 1
                        continue
                    require(
                        (sid, gid, who, skill, stamp, quality, slot, charges)
                        == tuple(
                            e.get(k)
                            for k in (
                                "series_id",
                                "game_id",
                                "player_id",
                                "ability",
                                "occurred_at",
                                "quality",
                                "slot",
                                "charges_consumed",
                            )
                        ),
                        "Supplement identity " + sid,
                    )
                    supplements["linked"] += 1
                    if quality == "ok":
                        require(
                            (x, y, z, dx, dy, dz, vx, vy, vz)
                            == tuple(
                                (e["interpolated"].get(k) or {}).get(c)
                                for k in ("position", "view", "velocity")
                                for c in "xyz"
                            ),
                            "Position or motion " + sid,
                        )
                        supplements[project(info[gid], x, y, "cast")] += 1
                supplements["unused_in_accepted_series"] += len(casts)
            if i % 90 == 0:
                print("Checked", i + len(paths[i : i + 18]), flush=True)
            for gid, x, y in db.execute(
                "select gid,x,y from roster join rounds using(rid)"
            ).fetchall():
                g = info[gid]
                kind = project(g, x, y, "freeze")
                projections[g["map"] + "/" + g["patch"] + "/" + kind] += 1
        require(total == raw["events"], "Event count")
        for dim in coverage:
            require(
                sum(c["casts"] for c in coverage[dim].values()) == raw["casts"],
                "Coverage " + dim,
            )
        raw["spatial"] = spatial
        raw["supplement_check"] = supplements
        raw["projection"] = Counter()
        for key, n in projections.items():
            raw["projection"][key.split("/")[-1]] += n
        write(
            HOME / "validation" / "coverage.json",
            dict(coverage=coverage, patches=projections),
        )
        db.read_parquet([str(DEST / s / "events.parquet") for s in paths]).create_view(
            "whole"
        )
        # Bucket by identifier to bound exact distinct checks.
        db.execute(
            f"""copy (select eid,hash(eid)%16 as bucket from whole) to '{scratch.as_posix()}/keys' (format parquet,partition_by (bucket))"""
        ).fetchall()
        for bucket in (scratch / "keys").iterdir():
            db.read_parquet(str(bucket / "*.parquet")).create_view("part", replace=True)
            require(
                db.execute("select count(*)=count(distinct eid) from part").fetchall()[
                    0
                ][0],
                "Duplicate event",
            )
    write(HOME / "validation" / "summary.json", raw)
    return raw


if __name__ == "__main__":
    print(json.dumps({k: v for k, v in inspect_data().items() if k != "types"}))
