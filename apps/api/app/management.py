"""Loopback controls for the fixed local importer. No user-specified files or commands."""

import csv
import io
import json
import os
import re
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path
from threading import Lock
from typing import Literal

import httpx
import psutil
from fastapi import APIRouter, HTTPException, Request

from app.analytics import library, revision
from app.config import DATA, HOME, ROOT, STATE
from app.grid import Row, index
from app.ingestion import VERSION

router = APIRouter(prefix="/api/v1/dataset")
_lock = Lock()
_worker: subprocess.Popen[bytes] | None = None
_cached: tuple[float, Row] | None = None


def read(file: Path) -> Row:
    return json.loads(file.read_bytes()) if file.exists() else {}


def managed() -> bool:
    return (
        HOME is not None
        and DATA == HOME / "starter"
        and STATE == HOME / "state"
        and (ROOT / "scripts/pipeline.py").is_file()
    )


def local(req: Request) -> None:
    if (
        not req.client
        or req.client.host not in ("127.0.0.1", "::1", "testclient")
        or req.url.hostname not in ("localhost", "127.0.0.1", "testserver", "::1")
    ):
        raise HTTPException(403, "Only available on this computer")


def snapshot() -> Row:
    catalog = library(revision())
    cov = catalog.coverage
    result: Row = dict(
        managed=managed(),
        games=cov.games,
        rounds=cov.rounds,
        events=cov.events,
        casts=sum(cov.quality.values()),
        located=cov.quality.get("ok", 0),
        tournaments=len({g.tournament for g in catalog.games}),
        teams=len({t for g in catalog.games for t in g.teams}),
        players=len({p.pid for g in catalog.games for p in g.roster}),
        imported=cov.series,
        errors=[],
        running=False,
        verified=None,
        excluded=None,
    )
    if not HOME or not managed():
        return result
    cp = HOME / "checkpoints"
    progress = read(cp / "progress.json")
    pid = progress.get("pid")
    alive = bool(
        pid and psutil.pid_exists(pid) and time.time() - progress.get("time", 0) < 120
    )
    running = bool(alive or (_worker is not None and _worker.poll() is None))
    counts: Counter[str] = Counter()
    errors = []
    inputs = 0
    size = 0
    latest = 0
    indexed = 0
    available = 0
    for m in index(DATA, "val/series"):
        indexed += 1
        sid = m["series_id"]
        if not sid.isdigit():
            continue
        source = read(cp / "inputs" / (sid + ".json"))
        record = read(cp / "series" / (sid + ".json"))
        paths = [DATA / m[k] for k in ("file", "ability_supplement") if m[k]]
        present = all(f.is_file() for f in paths)
        available += int(present)
        inputs += int(present and source.get("status") == "downloaded")
        if present:
            size += sum(f.stat().st_size for f in paths)
        entry = source if source.get("status") == "failed" else record
        if entry.get("status") in ("verified", "excluded"):
            if (
                not present
                or source.get("status") != "downloaded"
                or record.get("version") != VERSION
                or record.get("revision") != source.get("revision")
                or not (STATE / sid / "audit.json").is_file()
                or (
                    record["status"] == "verified"
                    and not all(
                        (STATE / sid / (table + ".parquet")).is_file()
                        for table in ("events", "rounds", "roster")
                    )
                )
            ):
                entry = {"status": "pending"}
        counts[entry.get("status", "pending")] += 1
        if entry.get("status") == "failed":
            errors.append(dict(sid=sid, error=entry.get("error", "Failed validation")))
        if entry.get("status") == "verified":
            latest = max(latest, record.get("imported_at") or record.get("finished", 0))
    dbsize = sum(f.stat().st_size for f in STATE.glob("*/*") if f.is_file())
    dbsize += sum(f.stat().st_size for f in STATE.glob("*.sqlite"))
    remaining = indexed - counts["verified"] - counts["excluded"]
    speed = progress.get("speed", 0) if alive else 0
    code = _worker.poll() if _worker else None
    result.update(
        indexed=indexed,
        available=available,
        downloaded=inputs,
        verified=counts["verified"],
        excluded=counts["excluded"],
        remaining=remaining,
        failed=len(errors),
        errors=errors,
        bytes=size + dbsize,
        database=dbsize,
        last=latest,
        running=running,
        speed=speed,
        eta=remaining / speed if speed else None,
        validation="Running"
        if running
        else "Needs attention"
        if errors
        or code
        or remaining
        or counts["verified"] != cov.series
        or available != indexed
        or inputs != indexed
        else "Verified",
        mode=progress.get("mode", "idle"),
    )
    return result


@router.get("/status")
def get_status(request: Request) -> Row:
    global _cached
    local(request)
    with _lock:
        if not _cached or time.monotonic() - _cached[0] > 4:
            _cached = (time.monotonic(), snapshot())
        return _cached[1]


def compare_index(body: str, local_ids: set[str]) -> Row:
    remote = {row["series_id"] for row in csv.DictReader(io.StringIO(body))}
    if not remote or any(not k or not k.isdecimal() for k in remote):
        raise ValueError("Unexpected series index")
    return {
        "indexed": len(remote),
        "new": len(remote - local_ids),
        "absent": len(local_ids - remote),
    }


@router.post("/release")
def release(request: Request) -> Row:
    """Compare only the public upstream revision and series index, never local records."""
    local(request)
    if request.headers.get("x-stratos-local") != "1" or request.headers.get(
        "origin"
    ) not in (
        "http://127.0.0.1:3127",
        "http://localhost:3127",
        "http://127.0.0.1:8127",
    ):
        raise HTTPException(403, "Local confirmation required")
    if not managed() or HOME is None:
        raise HTTPException(409, "Configure the managed dataset first")
    repo = "cloud9esports/stl-hackathon-2026-grid-starter"
    try:
        head = subprocess.run(
            ["git", "ls-remote", "https://github.com/" + repo + ".git", "HEAD"],
            timeout=9,
            capture_output=True,
            text=True,
            check=True,
            env={**os.environ, "GIT_TERMINAL_PROMPT": "0"},
        ).stdout.split()[0]
        if not re.fullmatch("[0-9a-f]{40}", head):
            raise ValueError("Invalid revision")
        ids = {r["series_id"] for r in index(DATA, "val/series")}
        revisions = {
            read(HOME / "checkpoints" / "inputs" / (sid + ".json")).get("revision")
            for sid in ids
        }
        if revisions == {head}:
            return dict(indexed=len(ids), new=0, absent=0, current=True, revision=head)
        response = httpx.get(
            "https://raw.githubusercontent.com/"
            + repo
            + "/"
            + head
            + "/val/series.csv",
            timeout=8,
        ).raise_for_status()
        return dict(**compare_index(response.text, ids), current=False, revision=head)
    except (
        OSError,
        httpx.HTTPError,
        subprocess.SubprocessError,
        KeyError,
        IndexError,
        ValueError,
    ) as exc:
        raise HTTPException(
            503, "Unable to verify the official release. Local data unchanged."
        ) from exc


@router.post("/{action}", status_code=202)
def launch(
    request: Request, action: Literal["resume", "retry", "validate"]
) -> dict[str, bool]:
    global _worker, _cached
    local(request)
    if request.headers.get("x-stratos-local") != "1" or request.headers.get(
        "origin"
    ) not in (
        "http://127.0.0.1:3127",
        "http://localhost:3127",
        "http://127.0.0.1:8127",
    ):
        raise HTTPException(403, "Local confirmation required")
    if not HOME or not managed():
        raise HTTPException(409, "Configure the managed local dataset first")
    with _lock:
        if snapshot()["running"]:
            raise HTTPException(409, "An import is already active")
        path = HOME / "logs"
        path.mkdir(exist_ok=True)
        env = dict(
            os.environ,
            TEMP=str(HOME / "temp"),
            TMP=str(HOME / "temp"),
            TMPDIR=str(HOME / "temp"),
        )
        with (path / "management.log").open("ab") as log:
            _worker = subprocess.Popen(
                [sys.executable, str(ROOT / "scripts/pipeline.py"), action],
                cwd=ROOT,
                stdout=log,
                stderr=subprocess.STDOUT,
                stdin=subprocess.DEVNULL,
                env=env,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            )
        _cached = None
    return {"started": True}
