"""Report aggregate missingness without copying any event rows to the repo."""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "apps/api"))


def main() -> None:
    import duckdb
    from app.config import STATE
    from app.ingestion import audits, validate

    data = audits()
    if not data:
        raise SystemExit("Import at least one series first.")
    report = validate()
    report["series_without_supplement"] = sum(not a["supplement"] for a in data)
    report["unlinked_supplement_events"] = sum(a["outside_feed"] for a in data)
    report["duplicates"] = sum(a["duplicates"] for a in data)
    with duckdb.connect(config={"threads": 2}) as db:
        for name in ("events", "roster"):
            db.read_parquet(
                [str(STATE / a["sid"] / f"{name}.parquet") for a in data if a["games"]]
            ).create_view(name)
        report["events_by_kind"] = db.execute("""select kind,count(*) as observations,
            count(x) as located,count(dx) as aim,count(weapon) as weapon
            from events group by kind order by observations desc""").fetchall()
        report["snapshot_totals"] = db.execute(
            "select count(*),count(x),count(money),count(value),count(items) from roster"
        ).fetchall()[0]
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
