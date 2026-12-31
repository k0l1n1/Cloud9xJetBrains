"""Independent, read-only GRID reconciliation for the local accepted sample."""

import csv
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Any

import duckdb
import orjson
import zstandard as zstd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.config import DATA, STATE  # noqa: E402


def stream(path: str) -> Any:
    with zstd.open(DATA / path, "rt", encoding="utf-8") as src:
        for line in src:
            yield orjson.loads(line)


def check(entry: dict[str, str]) -> Counter[str]:
    folder = STATE / entry["series_id"]
    counts: Counter[str] = Counter()

    def require(ok: bool, field: str) -> None:
        if not ok:
            counts["error_" + field] += 1

    with duckdb.connect(config={"threads": 1}) as db:
        rs = {
            r[0]: r[1:]
            for r in db.read_parquet(str(folder / "rounds.parquet"))
            .project('rid,winner,"freeze","session"')
            .fetchall()
        }
        people = {
            (r[0], r[1]): r[2:]
            for r in db.read_parquet(str(folder / "roster.parquet"))
            .project("rid,pid,team,side,items,x,y")
            .fetchall()
        }
        ev = {
            e[0]: e[1:]
            for e in db.read_parquet(str(folder / "events.parquet"))
            .project("eid,rid,kind,actor,target,sec,weapon,x,y,dx,dy")
            .fetchall()
        }
    supp = (
        {
            s["grid_event_id"]: s
            for s in stream(entry["ability_supplement"])
            if s["in_grid"]
        }
        if entry["ability_supplement"]
        and (DATA / entry["ability_supplement"]).is_file()
        else {}
    )
    rid = ""
    session = 0
    active: dict[str, list[Any]] = {}
    freezes: dict[str, list[dict[str, Any]]] = {}
    for envelope in stream(entry["file"]):
        raw = envelope["occurredAt"]
        for e in envelope["events"]:
            k = e["type"]
            a, b = e["actor"]["id"], e["target"]["id"]
            if k == "grid-started-feed":
                rid = ""
                session += 1
            if k == "game-started-round":
                rid = f"{a}.{e['target']['state']['sequenceNumber']}"
                if rid in rs and session == rs[rid][2]:
                    active[rid] = []
                    freezes.pop(rid, None)
                else:
                    rid = ""
            if not rid:
                continue
            if (
                active[rid]
                and active[rid][-1][0] == "game-ended-round"
                and k != "game-!ended-round"
            ):
                continue
            if k == "game-!started-round":
                active.pop(rid)
                rid = ""
                continue
            if k == "round-ended-freezetime":
                require(e["includesFullState"], "partial_freeze")
                freezes[rid] = next(
                    g for g in e["seriesState"]["games"] if g["id"] == rid.split(".")[0]
                )["teams"]
            if (
                not k.startswith(
                    (
                        "player-",
                        "round-",
                        "team-won-round",
                        "team-!won-round",
                        "team-completed-",
                        "team-!completed-",
                        "game-ended-round",
                        "game-!ended-round",
                        "game-started-round",
                    )
                )
                or k == "team-won-game"
            ):
                continue
            if "-!" in k:
                counts["undo"] += 1
                for i in reversed(range(len(active[rid]))):
                    if active[rid][i][:3] == (k.replace("-!", "-"), a, b):
                        del active[rid][i]
                        break
                else:
                    counts["error_unmatched_undo"] += 1
                continue
            delta = (
                e["actor"].get("stateDelta", {}).get("game", {}).get("weaponKills", {})
            )
            w = [name for name, n in delta.items() if n == 1]
            active[rid].append((k, a, b, e["id"], raw, w[0] if len(w) == 1 else None))
    require(rs.keys() == active.keys(), "rounds")
    for rid, items in active.items():
        winner, freeze, _ = rs[rid]
        require([v[1] for v in items if v[0] == "team-won-round"] == [winner], "winner")
        for t in freezes[rid]:
            for p in t["players"]:
                if p.get("participationStatus") == "inactive":
                    require((rid, p["id"]) not in people, "inactive_slot")
                    counts["inactive_slots"] += 1
                    continue
                held = sorted(
                    item["id"]
                    for item in p["inventory"]["items"]
                    if item["quantity"] > 0
                )
                counts["operator"] += int("operator" in held)
                require(
                    people.pop((rid, p["id"]))
                    == (
                        t["id"],
                        t["side"],
                        held,
                        p["position"]["x"],
                        p["position"]["y"],
                    ),
                    "snapshot",
                )
                counts["players"] += 1
        for k, a, b, eid, raw, weapon in items:
            row = ev.pop(eid, None)
            if not row:
                counts["error_missing_" + k] += 1
                continue
            sec = (
                round(datetime.fromisoformat(raw).timestamp() * 1000) - freeze
            ) / 1000
            require(row[:6] == (rid, k, a, b, sec, weapon), "event")
            if k == "round-ended-freezetime":
                require(sec == 0, "clock")
            counts["events"] += 1
            if k == "player-used-ability":
                counts["casts"] += 1
                s = supp.get(eid)
                if s:
                    require(
                        (s["game_id"], s["player_id"], s["occurred_at"], s["ability"])
                        == (rid.split(".")[0], a, raw, b),
                        "supplement",
                    )
                if s and s["quality"] == "ok":
                    pt = s["interpolated"]
                    require(
                        row[6:]
                        == tuple(pt[t][c] for t in ["position", "view"] for c in "xy"),
                        "location",
                    )
                else:
                    require(row[6:] == (None,) * 4, "unknown")
    require(not people and not ev, "extra")
    counts.update(series=1, rounds=len(rs))
    return counts


def main() -> None:
    with (DATA / "val/series.csv").open(encoding="utf-8-sig") as f:
        entries = [
            e
            for e in csv.DictReader(f)
            if (STATE / e["series_id"] / "rounds.parquet").is_file()
        ]
    if not entries:
        raise SystemExit("No imported data")
    counts: Counter[str] = Counter()
    with ProcessPoolExecutor(max_workers=2) as pool:
        for i, part in enumerate(pool.map(check, entries), 1):
            counts.update(part)
            if i % 10 == 0 or i == len(entries):
                print(dict(counts), flush=True)
    if any(k.startswith("error_") for k in counts):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
