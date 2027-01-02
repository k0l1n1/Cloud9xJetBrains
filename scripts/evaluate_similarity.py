"""Does retrieval find rounds that went to the same site? Later rounds query earlier series only."""

import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.analytics import library, revision
from app.similar import combine, parts, table

QUERIES = 250
NEIGHBORS = 10


def main() -> None:
    version = revision()
    counts: dict[str, int] = {}
    for g in library(version).games:
        counts[g.map] = counts.get(g.map, 0) + 1
    rng = np.random.default_rng(17)
    report = {}
    for area in sorted(counts, key=lambda m: -counts[m])[:6]:
        for moment in (20, 40):
            t = table(version, area, moment)
            dates = np.array([r["date"] for r in t.rows])
            attack = np.array([r["side"] == "attacker" for r in t.rows])
            hidden = np.array([not r["planted"] for r in t.rows])
            eligible = attack & hidden & (t.plants >= 0)
            cut = np.sort(dates[eligible])[int(eligible.sum() * 0.7)]
            pool = np.flatnonzero(eligible & (dates < cut))
            late = np.flatnonzero(eligible & (dates >= cut))
            queries = rng.choice(late, min(QUERIES, len(late)), replace=False)
            hit, frequent = [], []
            labels = t.plants[pool]
            share = np.bincount(labels, minlength=len(t.sites)) / len(labels)
            for q in queries.tolist():
                best = np.argsort(-combine(parts(t, q, pool)), kind="stable")[
                    :NEIGHBORS
                ]
                hit.append(np.mean(labels[best] == t.plants[q]))
                frequent.append(share[t.plants[q]])
            diff = np.array(hit) - np.array(frequent)
            boot = diff[rng.integers(len(diff), size=(1000, len(diff)))].mean(axis=1)
            report[f"{area} {moment}s"] = dict(
                queries=len(queries),
                pool=len(pool),
                same_site=round(float(np.mean(hit)), 3),
                random=round(float(np.mean(frequent)), 3),
                gain=[round(float(v), 3) for v in np.quantile(boot, [0.025, 0.975])],
            )
            print(
                f"{area} {moment}s", json.dumps(report[f"{area} {moment}s"]), flush=True
            )


if __name__ == "__main__":
    main()
