import orjson
import pytest
import zstandard as zstd
from app.analytics import clusters, metric, phase
from app.grid import cast_info, checked, envelopes, inventory, merge, records, undo, utc
from app.models import Filters


def test_stream(tmp_path):
    file = tmp_path / "f"
    file.write_bytes(zstd.ZstdCompressor().compress(b'{"data":"yes"}\n{"other":3}'))
    assert list(records(file)) == [{"data": "yes"}, {"other": 3}]
    file.write_bytes(file.read_bytes()[:-2])
    with pytest.raises(ValueError):
        list(records(file))
    file.write_bytes(zstd.ZstdCompressor().compress(b"wrong"))
    with pytest.raises(ValueError, match="line 1"):
        list(records(file))
    with pytest.raises(ValueError):
        checked(tmp_path, "../other")


def test_state():
    state = {
        "teams": [dict(id="a", players=[dict(id="x", kills=1), dict(id="y", kills=5)])]
    }
    merge(state, {"teams": [dict(id="a", players=[dict(id="x", health=10)])]})
    assert state["teams"][0]["players"] == [
        dict(id="x", kills=1, health=10),
        dict(id="y", kills=5),
    ]
    assert inventory({}) is None
    assert inventory(
        {
            "inventory": {
                "items": [
                    {"quantity": 1, "id": "operator"},
                    {"quantity": 0, "id": "odin"},
                ]
            }
        }
    ) == ["operator"]
    es = [dict(kind="buy", actor="t", target="x", seq=i) for i in (1, 2)]
    assert undo(es, "buy", "t", "x") and es[0]["seq"] == 1 and len(es) == 1
    assert not undo(es, "buy", "z", "x")


def test_sessions(tmp_path):
    file = tmp_path / "f"
    env = dict(seriesId="42", events=[dict(type="grid-started-feed")], sequenceNumber=1)
    file.write_bytes(
        zstd.ZstdCompressor().compress(
            b"\n".join(orjson.dumps(dict(env, id=i)) for i in ["a", "a", "b"])
        )
    )
    assert [n for n, _ in envelopes(file, "42")] == [1, 2]
    with pytest.raises(ValueError):
        list(envelopes(file, "43"))


def test_join():
    s = dict(
        game_id="g",
        player_id="p",
        occurred_at="time",
        quality="ok",
        interpolated=dict(position=dict(x=1, y=2), view=dict(x=0, y=-1)),
    )
    e = dict(actor=dict(id="p"))
    assert cast_info(s, e, "g", "time")["dy"] == -1
    assert cast_info(s, e, "x", "time")["quality"] == "mismatch"
    assert "x" not in cast_info(dict(s, quality="gap_exceeded"), e, "g", "time")
    assert utc("1970-01-01T00:00:01.123Z") == 1123


def test_metrics():
    assert metric("x", [], "x").total == 0
    assert metric("x", [("a", True), ("a", True), ("b", None)], "x").hits == 1
    assert phase(-1) == "buy" and phase(20) == "mid" and phase(60) == "late"
    with pytest.raises(ValueError):
        Filters(team="x", start=4, stop=3)
    a = dict(x=30, y=52, rid="r")
    assert clusters([a] * 3, 100) == []
    assert (
        len(clusters([a, dict(a, rid="z"), dict(a, rid="q"), dict(a, x=1000)], 100))
        == 1
    )
