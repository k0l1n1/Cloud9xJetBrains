"""Fetch VAL inputs at a pinned official revision and verify their Git blob IDs."""

import csv
import hashlib
import json
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

HOME = Path(os.environ["STRATOS_HOME"]).resolve()
SOURCE = HOME / "starter"
CHECK = HOME / "checkpoints"
UPSTREAM = "cloud9esports/stl-hackathon-2026-grid-starter"
PIN = "af2355877299e99b27e247951415e6fb5a40fc82"


def guard() -> None:
    if datetime.now(UTC) >= datetime(2027, 2, 3, 23, tzinfo=UTC):
        raise RuntimeError("Review GRID access period before continuing")
    if shutil.disk_usage(HOME).free < 5 * 1024**3:
        raise OSError("Free space below 5 GiB")


def write(path: Path, data: Any) -> None:
    path.parent.mkdir(exist_ok=True, parents=True)
    temp = path.with_suffix(".tmp")
    temp.write_text(json.dumps(data), encoding="utf8")
    for i in range(10):
        try:
            os.replace(temp, path)
            return
        except PermissionError:
            if i == 9:
                raise
            time.sleep(0.1)


def digest(data: bytes) -> str:
    return hashlib.sha1(
        f"blob {len(data)}\0".encode() + data, usedforsecurity=False
    ).hexdigest()


def manifest(seed: Path) -> dict[str, str]:
    rev = subprocess.check_output(
        ["git", "-C", str(seed), "rev-parse", "HEAD"], text=True
    ).strip()
    if rev != PIN:
        raise RuntimeError("Unexpected checkout revision")
    tree = subprocess.check_output(
        [
            "git",
            "-C",
            str(seed),
            "ls-tree",
            "-r",
            PIN,
            "--",
            "meta",
            "val",
            "val-ability-supplements",
            "LICENSE.md",
            "README.md",
            "AGENTS.md",
        ],
        text=True,
    )
    return {line.split()[3]: line.split()[2] for line in tree.splitlines()}


def main() -> None:
    guard()
    seed = Path(sys.argv[1]).resolve()
    tree = manifest(seed)
    start = time.time()
    with httpx.Client(timeout=45, follow_redirects=False) as client:

        def ensure(rel: str) -> dict[str, Any]:
            dest = (SOURCE / rel).resolve()
            if not dest.is_relative_to(SOURCE) or rel not in tree:
                raise ValueError("Unindexed source")
            dest.parent.mkdir(parents=True, exist_ok=True)
            raw = b""
            for file in [dest, seed / rel]:
                if file.is_file():
                    raw = file.read_bytes()
                    if digest(raw) == tree[rel]:
                        break
            if digest(raw) != tree[rel]:
                for attempt in range(5):
                    guard()
                    try:
                        response = client.get(
                            f"https://raw.githubusercontent.com/{UPSTREAM}/{PIN}/{rel}"
                        )
                        response.raise_for_status()
                        raw = response.content
                        if digest(raw) != tree[rel]:
                            raise ValueError("Git integrity mismatch")
                        break
                    except (httpx.HTTPError, ValueError) as exc:
                        if attempt == 4:
                            raise
                        delay = 2**attempt
                        if isinstance(
                            exc, httpx.HTTPStatusError
                        ) and exc.response.status_code in (403, 429):
                            delay = max(
                                60, int(exc.response.headers.get("retry-after", "60"))
                            )
                        time.sleep(delay)
            if not dest.exists() or digest(dest.read_bytes()) != tree[rel]:
                temp = dest.with_suffix(".part")
                temp.write_bytes(raw)
                if digest(temp.read_bytes()) != tree[rel]:
                    raise OSError("Write verification failed")
                os.replace(temp, dest)
            return dict(
                bytes=len(raw), sha256=hashlib.sha256(raw).hexdigest(), blob=tree[rel]
            )

        for rel in tree:
            if not rel.endswith(".zst"):
                ensure(rel)
        with (SOURCE / "val/series.csv").open(encoding="utf-8-sig") as f:
            rows = list(csv.DictReader(f))
        assert len({r["series_id"] for r in rows}) == len(rows)
        assert {r[k] for r in rows for k in ["file", "ability_supplement"] if r[k]} == {
            k for k in tree if k.endswith(".zst")
        }

        def fetch(row: dict[str, str]) -> dict[str, Any]:
            sid = row["series_id"]
            mark = CHECK / "inputs" / (sid + ".json")
            status: dict[str, Any] = dict(sid=sid, revision=PIN, status="downloading")
            write(mark, status)
            try:
                for k in ("file", "ability_supplement"):
                    if row[k]:
                        status[k] = ensure(row[k])
                status["status"] = "downloaded"
            except Exception as exc:
                status.update(status="failed", error=str(exc)[:260])
            write(mark, status)
            return status

        rows.sort(key=lambda r: (not (seed / r["file"]).exists(), r["series_id"]))
        errors = 0
        with ThreadPoolExecutor(4) as pool:
            for i, res in enumerate(pool.map(fetch, rows), 1):
                if res["status"] == "failed":
                    print(res["sid"], res["error"], flush=True)
                    errors += 1
                if i % 10 == 0 or i == len(rows):
                    print(i, len(rows), errors, round(time.time() - start), flush=True)
        if errors:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
