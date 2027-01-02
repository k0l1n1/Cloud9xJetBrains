"""Do habits labeled from earlier series still appear in the held-out later series?

Labels never see the later window. Results stay in the terminal as totals only.
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "apps/api"))
from app.analytics import library, revision
from app.forecast import trained
from app.preparation import Scope, choose, field, sample, take

MINIMUM = 30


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
    order = np.random.default_rng(23).permutation(len(pairs))[:60]
    rows = []
    for i in order.tolist()[part::parts]:
        area, team = pairs[i]
        scope = Scope(team="0", opponent=team, map=area)
        picked = take(choose(games, scope, team), scope.recent)
        found = sample(picked, team, scope, peers=field(games, scope, team))["findings"]
        for f in found:
            if f["peer"]["rate"] is None or f["validation"]["total"] < MINIMUM:
                continue
            rows.append(
                (
                    i,
                    f["peer"]["label"],
                    f["discovery"]["rate"],
                    f["validation"]["rate"],
                    f["peer"]["rate"],
                )
            )
    print("ROWS", json.dumps(rows))


def report(lines: list[str]) -> None:
    groups: dict[str, list[list[float]]] = defaultdict(list)
    teams: dict[str, set[int]] = defaultdict(set)
    for line in lines:
        for case, label, early, late, peer in json.loads(line.removeprefix("ROWS ")):
            groups[label].append([early, late, peer, case])
            teams[label].add(case)
    for label, rows in groups.items():
        a = np.array(rows)
        early, late = a[:, 0] - a[:, 2], a[:, 1] - a[:, 2]
        print(
            label,
            dict(
                findings=len(a),
                team_maps=len(teams[label]),
                early_gap=round(float(early.mean()), 3),
                later_gap=round(float(late.mean()), 3),
                still_10_points_above=round(float((late >= 0.1).mean()), 3),
                fell_to_average_or_below=round(float((late <= 0).mean()), 3),
            ),
        )
    operator = trained(revision())["operator"]
    print("Operator", {k: v for k, v in operator.items() if k != "teams"})


if __name__ == "__main__":
    if sys.argv[1] == "report":
        report([x for x in sys.stdin.read().splitlines() if x.startswith("ROWS ")])
    else:
        main(int(sys.argv[1]), int(sys.argv[2]))
