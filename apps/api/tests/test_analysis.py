from types import SimpleNamespace
from typing import cast

from app.analytics import anchor, patterns, trades
from app.models import Filters, Game


def test_site_reference():
    assert anchor("lotus", 7736, 6057) == "centered 5 m E of A"
    assert anchor("unknown", 123, 567) == "centered at (123, 567) cm"


def test_trade_boundaries():
    death = dict(
        kind="player-killed-player",
        actor="bad",
        target="one",
        stamp=4000,
        sec=4,
        team="away",
    )
    reply = dict(death, actor="two", target="bad", stamp=9000, sec=9, team="home")
    assert trades([death, reply], {"one": {}}, Filters(team="home")) == [True]
    assert trades([death, reply], {"one": {}}, Filters(team="home", trade=4)) == [False]
    assert trades(
        [death, dict(reply, actor="one")], {"one": {}}, Filters(team="home")
    ) == [False]


def test_later_date():
    games = {
        str(i): cast(Game, SimpleNamespace(sid=str(i), date=f"2026-01-0{i}"))
        for i in (1, 2, 3)
    }
    key = ("lotus", "defender", "alice", "cypher", "trapwire")
    rows = [
        dict(x=1, y=2, rid=f"{g}.{r}", name="A", eid=f"cast-{g}-{r}")
        for g in games
        for r in range(6)
    ]
    result = patterns({key: rows[:14]}, {key[:4]: {r["rid"] for r in rows}}, games, 400)
    assert result[0].hits == 14 and result[0].total == 18
    assert "2/6 on 2026-01-03" in result[0].later
