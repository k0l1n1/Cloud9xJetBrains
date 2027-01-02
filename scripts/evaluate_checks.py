"""Would the report have helped? Scout each team from earlier days, then open its next match.

Prints totals only. Team and player names never leave the process.
Run parts side by side, then pipe the ROWS lines into the report step.
"""

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.analytics import library, revision
from app.preparation import Scope
from app.reality import check


def main(part: int, parts: int) -> None:
    games = library(revision()).games
    pairs = sorted(
        {
            (g.map, t)
            for g in games
            for t in g.teams
            if len({h.sid for h in games if h.map == g.map and t in h.teams}) >= 8
        }
    )
    order = np.random.default_rng(31).permutation(len(pairs))
    # The first 60 chose the rule for outdated roles. These 60 took no part in it.
    chosen = sorted(order[60:120].tolist(), key=lambda i: pairs[i])
    rows = []
    for i in chosen[part * len(chosen) // parts : (part + 1) * len(chosen) // parts]:
        area, team = pairs[i]
        scope = Scope(team="0", opponent=team, map=area).model_dump_json()
        result = check(revision(), scope, "")["result"]
        for h in result["habits"]:
            b = h["before"]
            rows.append(
                (
                    i,
                    h["outcome"],
                    b["hits"] / b["total"],
                    h["peer"],
                    h["hits"],
                    h["total"],
                )
            )
    print("ROWS", json.dumps(rows))


def report(lines: list[str]) -> None:
    rows = [r for x in lines for r in json.loads(x.removeprefix("ROWS "))]
    used = [r for r in rows if r[1] in ("Seen again", "Not repeated")]
    cases = sorted({r[0] for r in used})
    print("Outcomes", dict(Counter(r[1] for r in rows)), "matches", len(cases))

    def pooled(group: list[list[Any]]) -> tuple[float, float, float, float]:
        n = sum(r[5] for r in group)
        return (
            sum(r[1] == "Seen again" for r in group) / len(group),
            sum(r[2] * r[5] for r in group) / n,
            sum(r[4] for r in group) / n,
            sum(r[3] * r[5] for r in group) / n,
        )

    print("Seen again, report rate, match rate, other teams", np.round(pooled(used), 3))
    rng = np.random.default_rng(5)
    by = {c: [r for r in used if r[0] == c] for c in cases}
    draws = [
        pooled([r for c in rng.choice(cases, len(cases)) for r in by[int(c)]])
        for _ in range(1000)
    ]
    print(
        "95% match bootstrap", np.round(np.quantile(draws, [0.025, 0.975], axis=0), 3)
    )


if __name__ == "__main__":
    if sys.argv[1] == "report":
        report([x for x in sys.stdin.read().splitlines() if x.startswith("ROWS ")])
    else:
        main(int(sys.argv[1]), int(sys.argv[2]))
