"""Rolling pre-series forecast for a team's use of one named agent on a known map."""

import hashlib
import math
from collections import Counter, defaultdict
from functools import lru_cache

from app.agents import display, identity
from app.analytics import library
from app.grid import Row
from app.models import Game


def scores(pairs: list[tuple[float, int]]) -> Row:
    if not pairs:
        return {}
    n = len(pairs)
    bins: dict[int, float] = defaultdict(float)
    for p, y in pairs:
        bins[int(p * 10)] += p - y
    return dict(
        n=n,
        brier=sum((p - y) ** 2 for p, y in pairs) / n,
        logloss=-sum(math.log(p if y else 1 - p) for p, y in pairs) / n,
        ece=sum(abs(v) for v in bins.values()) / n,
        accuracy=sum((p >= 0.5) == bool(y) for p, y in pairs) / n,
    )


def estimates(w: int, n: int, h: int, k: int) -> tuple[float, float, float]:
    base = (h + 1) / (k + 2)
    return base, (w + 1) / (n + 2), (w + 4 * base) / (n + 4)


def evaluate(games: list[Game]) -> Row:
    dates: dict[str, set[str]] = defaultdict(set)
    for g in games:
        dates[g.sid].add(g.date[:10])
    days: dict[str, list[tuple[str, str, list[str], str, str]]] = defaultdict(list)
    seen = set()
    for g in games:
        if len(dates[g.sid]) != 1 or not g.date or g.gid in seen:
            continue
        seen.add(g.gid)
        for t in g.teams:
            agents = sorted(identity(p.agent) for p in g.roster if p.team == t)
            if len(agents) == len(set(agents)) == 5 and all(agents):
                days[g.date[:10]].append((g.map, t, agents, g.sid, g.gid))
    calendar = sorted(days)
    if len(calendar) < 10:
        return dict(status="Insufficient dated history", maps={})
    start = calendar[len(calendar) * 6 // 10]
    hold = calendar[len(calendar) * 8 // 10]
    initial: dict[str, Counter[str]] = defaultdict(Counter)
    for day in calendar:
        if day >= start:
            break
        for m, _, agents, _, _ in days[day]:
            initial[m].update(agents)
    targets = {m: sorted(c, key=lambda a: (-c[a], a))[0] for m, c in initial.items()}
    history: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])

    def probs(m: str, t: str) -> tuple[float, float, float]:
        return estimates(*history[m, t], *history[m, ""])

    raw: dict[tuple[str, bool], list[tuple[tuple[float, float, float], int, str]]] = (
        defaultdict(list)
    )
    fingerprint = hashlib.sha256()
    support: dict[tuple[str, str], list[str]] = defaultdict(list)
    for day in calendar:
        updates = []
        for m, t, agents, sid, gid in sorted(days[day]):
            fingerprint.update(repr((day, m, t, agents, sid, gid)).encode())
            if m not in targets:
                continue
            y = int(targets[m] in agents)
            if day >= start and history[m, t][1] >= 3:
                raw[m, day >= hold].append((probs(m, t), y, sid))
            updates.append((m, t, y, gid))
        for m, t, y, gid in updates:
            support[m, t].append(gid)
            for key in ((m, t), (m, "")):
                history[key][0] += y
                history[key][1] += 1
    maps = {}
    for m, a in targets.items():

        def metrics(final: bool, area: str = m) -> list[Row]:
            return [
                scores([(pr[i], y) for pr, y, _ in raw[area, final]]) for i in range(3)
            ]

        dev = metrics(False)
        test = metrics(True)

        def passes(group: list[Row], final: bool, area: str = m) -> bool:
            return (
                len({sid for _, _, sid in raw[area, final]}) >= 20
                and group[2]["n"] >= 50
                and group[2]["ece"] <= 0.10
                and all(
                    group[2][metric] < min(b[metric] for b in group[:2])
                    for metric in ("brier", "logloss")
                )
            )

        enabled = passes(dev, False) and passes(test, True)
        teams = {
            t: dict(
                hits=h,
                total=k,
                games=support[m, t],
                probability=probs(m, t)[2] if enabled and k >= 3 else None,
            )
            for (area, t), (h, k) in history.items()
            if area == m and t
        }
        maps[m] = dict(
            target=display(a), validation=dev, test=test, enabled=enabled, teams=teams
        )
    return dict(
        status="Rolling evaluation",
        version="pick-1",
        fingerprint=fingerprint.hexdigest(),
        first=calendar[0],
        start=start,
        hold=hold,
        last=calendar[-1],
        maps=maps,
    )


@lru_cache(maxsize=1)
def trained(version: int) -> Row:
    return evaluate(library(version).games)
