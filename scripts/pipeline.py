"""One local writer. Inputs, verified partitions and progress survive restarts."""

import hashlib
import json
import os
import sys
import time
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ProcessPoolExecutor, wait
from pathlib import Path
from typing import Any

import psutil
from acquire import CHECK, HOME, PIN, SOURCE, guard, write

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.grid import Row
from app.ingestion import VERSION, catalog, ingest, validate

DEST = HOME / "state"


def status(sid: str) -> Path:
    return CHECK / "series" / (sid + ".json")


def read(p: Path) -> Row:
    return json.loads(p.read_text(encoding="utf8")) if p.is_file() else {}


def intact(sid: str, old: Row) -> bool:
    checks = old.get("checksums", {})
    return bool(checks) and all(
        (DEST / sid / k).is_file()
        and hashlib.sha256((DEST / sid / k).read_bytes()).hexdigest() == v
        for k, v in checks.items()
    )


def process(m: Row, source: Row, force: bool) -> Row:
    sid = m["series_id"]
    start = time.time()
    old = read(status(sid))
    item: Row = dict(source, version=VERSION, status="processing", started=start)
    write(status(sid), item)
    try:
        guard()
        for k in ["file", "ability_supplement"]:
            if m[k]:
                if (
                    hashlib.sha256((SOURCE / m[k]).read_bytes()).hexdigest()
                    != source[k]["sha256"]
                ):
                    raise ValueError("Input hash changed. Run acquisition again")
        if force:
            if not intact(sid, old):
                raise ValueError("Missing or damaged partition. Retry the import.")
            a = read(DEST / sid / "audit.json")
        else:
            # Build in a private work directory. Keep the published partition until verified.
            work = HOME / "staging" / "partitions"
            a = ingest(m, SOURCE, work)
            if (
                old.get("checksums")
                and old.get("digest") == a["digest"]
                and any(
                    not (work / sid / k).exists()
                    or hashlib.sha256((work / sid / k).read_bytes()).hexdigest() != v
                    for k, v in old["checksums"].items()
                )
            ):
                work = HOME / "staging" / str(time.time_ns())
                a = ingest(m, SOURCE, work)
        item.update(
            status="validating",
            rounds=a["rounds"],
            events=a["events"],
            games=len(a["games"]),
            discovered=a["types"].get("series-started-game", 0),
            excluded=a["excluded"],
            reasons=a.get("reasons", {}),
            casts=sum(a["quality"].values()),
            located=a["quality"].get("ok", 0),
            quality=a["quality"],
            digest=a["digest"],
        )
        write(status(sid), item)
        validate(DEST if force else work, [a])
        if a["quality"].get("mismatch"):
            raise ValueError("Conflicting supplement IDs")
        if not force:
            import shutil

            dest = DEST / sid
            dest.mkdir(parents=True, exist_ok=True)
            for name in (
                "rounds.parquet",
                "roster.parquet",
                "events.parquet",
                "audit.json",
            ):
                src = work / sid / name
                if src.exists():
                    temp = dest / (name + ".tmp")
                    shutil.copyfile(src, temp)
                    os.replace(temp, dest / name)
            item["imported_at"] = time.time()
        else:
            item["imported_at"] = old.get("imported_at", old.get("finished"))
        item["status"] = "verified" if a["games"] else "excluded"
        if not a["games"] and not m["games"]:
            item["reason"] = "No valid completed session"
        item["checksums"] = {
            p.name: hashlib.sha256(p.read_bytes()).hexdigest()
            for p in (DEST / sid).iterdir()
            if p.is_file()
        }
    except Exception as exc:
        item.update(status="failed", error=type(exc).__name__ + ": " + str(exc)[:300])
    item.update(duration=round(time.time() - start, 3), finished=time.time())
    write(status(sid), item)
    return item


def run(mode: str) -> None:
    guard()
    start = time.time()
    entries = catalog(SOURCE)
    if not entries:
        raise RuntimeError("No official index")
    pending = set(entries)
    jobs: dict[Any, str] = {}
    stats: Counter[str] = Counter()
    baseline = 0
    for sid in sorted(entries):
        old = read(status(sid))
        if (
            mode != "validate"
            and old.get("version") == VERSION
            and old.get("revision") == PIN
            and old.get("status") in ("verified", "excluded")
            and intact(sid, old)
            and read(CHECK / "inputs" / (sid + ".json")).get("status") == "downloaded"
        ):
            stats[old["status"]] += 1
            baseline += 1
            pending.remove(sid)
    last = time.time()
    with ProcessPoolExecutor(max_workers=3) as pool:
        while pending or jobs:
            guard()
            free = psutil.virtual_memory().available // 1048576
            limit = 3 if free > 1250 else 2 if free > 550 else 1 if free > 220 else 0
            if len(jobs) < limit:
                for sid in sorted(pending):
                    source = read(CHECK / "inputs" / (sid + ".json"))
                    if source.get("status") == "failed":
                        stats["failed"] += 1
                        pending.remove(sid)
                        continue
                    if (
                        source.get("status") != "downloaded"
                        or source["revision"] != PIN
                    ):
                        continue
                    pending.remove(sid)
                    jobs[
                        pool.submit(process, entries[sid], source, mode == "validate")
                    ] = sid
                    if len(jobs) >= limit:
                        break
            if jobs:
                for job in wait(jobs, timeout=3, return_when=FIRST_COMPLETED).done:
                    sid = jobs.pop(job)
                    item = job.result()
                    stats[item["status"]] += 1
                    last = time.time()
                    if item["status"] == "failed":
                        print(sid, item["error"], flush=True)
            elif mode != "follow" or time.time() - last > 300:
                break
            else:
                time.sleep(3)
            done = sum(stats.values())
            progress = dict(
                pid=os.getpid(),
                mode=mode,
                start=start,
                time=time.time(),
                indexed=len(entries),
                counts=stats,
                active=list(jobs.values()),
                remaining=len(pending) + len(jobs),
                free_mb=free,
                workers=limit,
                speed=(done - baseline) / (time.time() - start),
            )
            write(CHECK / "progress.json", progress)
            if done % 10 == 0:
                print(done, dict(stats), round(time.time() - start), flush=True)
    write(
        CHECK / "progress.json",
        dict(
            pid=0,
            mode=mode,
            start=start,
            time=time.time(),
            indexed=len(entries),
            counts=stats,
            remaining=len(pending),
            speed=(sum(stats.values()) - baseline) / (time.time() - start),
        ),
    )
    print(dict(stats), len(pending), flush=True)
    if stats["failed"] or pending:
        raise SystemExit(1)


if __name__ == "__main__":
    import socket

    with socket.socket() as lock:
        lock.bind(("127.0.0.1", 18127))
        mode = sys.argv[1] if len(sys.argv) > 1 else "resume"
        if mode in ("resume", "retry") and os.getenv("STRATOS_SEED"):
            import subprocess

            subprocess.run(
                [
                    sys.executable,
                    str(Path(__file__).with_name("acquire.py")),
                    os.environ["STRATOS_SEED"],
                ],
                check=False,
            )
        run(mode)
