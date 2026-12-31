"""Run the independent raw-feed checker on a deterministic cross-section."""

import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any

from acquire import CHECK, HOME, write
from source_check import check

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.config import DATA, STATE
from app.grid import index
from app.ingestion import audits


def main() -> None:
    rows = {r["series_id"]: r for r in index(DATA, "val/series")}
    output = HOME / "validation" / "source.json"
    import json

    prior: dict[str, Any] = (
        json.loads(output.read_bytes())["series"]
        if output.exists() and "--retry" in sys.argv
        else {}
    )
    results: dict[str, Any] = {
        sid: counts
        for sid, counts in prior.items()
        if not any(k.startswith("error") for k in counts)
    }
    covered: set[str] = set()
    counts: Counter[str] = Counter()
    for sid, c in results.items():
        counts.update(c)
        data = json.loads((STATE / sid / "audit.json").read_bytes())
        covered.add("event/" + rows[sid]["event"])
        covered.update("map/" + g["map"] for g in data["games"])
    while True:
        progress = json.loads((CHECK / "progress.json").read_bytes())
        for item in audits():
            sid = item["sid"]
            if not item["games"] or sid in results:
                continue
            tags = {"event/" + rows[sid]["event"]} | {
                "map/" + g["map"] for g in item["games"]
            }
            if (
                sid not in prior
                and not tags - covered
                and sid
                not in (
                    "2855006",
                    "2890336",
                    "2819676",
                    "2890334",
                    "2890361",
                )
            ):
                continue
            marker = CHECK / "series" / (sid + ".json")
            if (
                not marker.exists()
                or json.loads(marker.read_bytes())["status"] != "verified"
            ):
                continue
            if not (STATE / sid / "rounds.parquet").is_file():
                continue
            try:
                sample = check(rows[sid])
                counts.update(sample)
                results[sid] = dict(sample)
                if not any(k.startswith("error") for k in sample):
                    covered.update(tags)
            except Exception as exc:
                results[sid] = {"error": str(exc)}
                counts["error_checker"] += 1
            write(output, dict(series=results, counts=counts, covered=sorted(covered)))
            print(len(results), len(covered), dict(counts), flush=True)
        if "follow" not in sys.argv or not progress["pid"]:
            break
        time.sleep(35)
    if not covered or any(k.startswith("error") for k in counts):
        raise SystemExit(1)


if __name__ == "__main__":
    main()
