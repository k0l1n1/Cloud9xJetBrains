"""Measure a running local API, discarding responses. No feed data is logged."""

import argparse
import json
import statistics
import time
import urllib.parse
import urllib.request


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--team", default="Cloud9")
    args = parser.parse_args()
    base = "http://127.0.0.1:8127/api/v1/"
    with urllib.request.urlopen(base + "teams", timeout=30) as r:
        teams = json.load(r)
    key = next((k for k, v in teams.items() if v == args.team), None)
    if not key:
        raise SystemExit("Requested team has no imported series.")
    url = base + "dashboard/overview?" + urllib.parse.urlencode({"team": key})
    ms = []
    for _ in range(11):
        t = time.perf_counter()
        with urllib.request.urlopen(url, timeout=30) as r:
            size = len(r.read())
        ms.append(round((time.perf_counter() - t) * 1000, 2))
    print(
        json.dumps(
            {
                "first_ms": ms[0],
                "bytes": size,
                "cached_median_ms": statistics.median(ms[1:]),
                "cached_max_ms": max(ms[1:]),
                "samples_ms": ms[1:],
            }
        )
    )


if __name__ == "__main__":
    main()
