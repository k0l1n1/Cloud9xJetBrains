"""Regressions for independently reproduced audit failures."""

from copy import deepcopy

import duckdb
import pytest
from app import analytics, coach, main
from app.grid import cast_info, inventory, merge
from app.ingestion import validate
from fastapi.testclient import TestClient
from sample import fixture
from starlette.websockets import WebSocketDisconnect


@pytest.fixture
def local(tmp_path, monkeypatch):
    state = tmp_path / "state"
    for m in (analytics, coach):
        monkeypatch.setattr(m, "STATE", state)
    monkeypatch.delenv("STRATOS_MODEL", raising=False)
    analytics.compute.cache_clear()
    analytics.library.cache_clear()

    def prepare(mutate=None):
        fixture(tmp_path / "input", state, mutate=mutate)
        return TestClient(main.app)

    yield prepare
    analytics.compute.cache_clear()
    analytics.library.cache_clear()


def test_replay_restores_team_events_reverses_and_deduplicates(local):
    def mutate(feeds, casts):
        frame = feeds[4]["events"]
        event = frame[0]
        reverse = deepcopy(event)
        reverse.update(id="undo", type="player-!used-ability", action="!used")
        team = dict(
            id="spike",
            type="team-completed-plantBomb",
            action="completed",
            actor=dict(type="team", id="11"),
            target=dict(type="plantBomb", id="plant"),
            includesFullState=False,
        )
        frame.extend([deepcopy(event), reverse, team])
        feeds[5]["occurredAt"] = feeds[3]["occurredAt"]
        casts[1]["occurred_at"] = feeds[3]["occurredAt"]

    with local(mutate) as client:
        events = client.get("/api/v1/evidence/test-map.1").json()["events"]
        assert [e["sec"] for e in events] == sorted(e["sec"] for e in events)
        assert [e["eid"] for e in events] == [
            "e3",
            "e4",
            "e6",
            "spike",
            "e7",
            "e8",
            "e9",
        ]
        assert len(client.get("/api/v1/evidence/test-map.2").json()["events"]) == 7
        assert (
            client.get("/api/v1/dashboard/overview?team=11").json()["cast_count"] == 3
        )


def test_inventory_denominators_and_partial_freeze(local):
    def mutate(feeds, casts):
        game = deepcopy(feeds[3]["events"][0]["seriesState"]["games"][0])
        del game["teams"][0]["players"][0]["inventory"]
        feeds[2]["events"][0]["seriesState"] = {"games": [game]}
        feeds[3]["events"][0].update(
            includesFullState=False,
            seriesState={
                "games": [
                    {
                        "id": "test-map",
                        "teams": [
                            {"id": "11", "players": [{"id": "111", "money": 150}]}
                        ],
                    }
                ]
            },
        )

    with local(mutate) as client:
        data = client.get("/api/v1/dashboard/overview?team=11").json()
        assert data["rounds"][0]["owners"] is None
        assert data["metrics"][3]["total"] == 3
        assert data["metrics"][8]["total"] == 0
        held = next(p for p in data["patterns"] if p["skill"] == "Held operator")
        assert held["hits"] == held["total"] == 3
        assert data["weapon_metrics"][4]["total"] == 2
        assert data["metrics"][6]["total"] == 4
        players = client.get("/api/v1/evidence/test-map.1").json()["players"]
        assert next(p["money"] for p in players if p["pid"] == "111") == 150


def test_bad_join_and_partial_ids():
    event = dict(actor={"id": "1"}, target={"id": "smoke"})
    s = dict(game_id="g", player_id="1", occurred_at="t", quality="ok", ability="wall")
    assert cast_info(s, event, "g", "t") == {"quality": "mismatch"}
    state = {"items": []}
    merge(state, {"items": [{"id": "a", "quantity": 2}, {"id": "a", "quantity": 0}]})
    assert state["items"] == [{"id": "a", "quantity": 0}]
    for bad in (None, {"items": [None]}, {"items": [{"id": "odin", "quantity": None}]}):
        assert inventory({"inventory": bad}) is None


def test_websocket_resume_no_gap_or_duplicates(local):
    with local() as client:
        path = "/api/v1/replay/test-map/stream?number=2&speed=10"
        expected = client.get("/api/v1/replay/test-map?number=2").json()["events"]
        with client.websocket_connect(path) as socket:
            seen = [socket.receive_json(), socket.receive_json()]
        with client.websocket_connect(path + "&offset=2") as socket:
            seen.extend(socket.receive_json() for _ in expected[2:])
            assert socket.receive()["code"] == 1000
        assert expected == seen
        with client.websocket_connect(path + "&offset=100") as socket:
            assert socket.receive()["code"] == 1008
        with (
            pytest.raises(WebSocketDisconnect),
            client.websocket_connect(path, headers={"origin": "https://example.org"}),
        ):
            pytest.fail("unexpected origin accepted")


def test_analyst_bounds_evidence_and_model_output(local, monkeypatch):
    with local() as client:

        def ask(q):
            return client.post(
                "/api/v1/assistant/query",
                json={"filters": {"team": "11"}, "question": q},
            ).json()

        assert (
            "insufficient" in ask("South operator?")["text"].lower()
            or "Select" in ask("South operator?")["text"]
        )
        assert ask("Late trapwire utility")["refs"] == []

        class Bogus:
            def raise_for_status(self):
                pass

            def json(self):
                return {
                    "choices": [
                        {"message": {"content": '{"topic":"weapon","number":99999}'}}
                    ]
                }

        monkeypatch.setenv("STRATOS_MODEL", "local-test")
        monkeypatch.setattr(coach.httpx, "post", lambda *args, **kwargs: Bogus())
        result = ask("Operator?")
        assert "99999" not in result["text"] and "4/4" in result["text"]
        for rid in result["refs"]:
            players = client.get("/api/v1/evidence/" + rid).json()["players"]
            assert any("operator" in p["items"] for p in players if p["team"] == "11")


def test_duplicate_physical_rows_are_rejected(local):
    with local():
        file = analytics.STATE / "12/events.parquet"
        with duckdb.connect() as db:
            db.execute(
                "create temp table d as select * from read_parquet(?)", [str(file)]
            )
            db.execute("insert into d select * from d limit 1")
            db.table("d").write_parquet(str(file))
        with pytest.raises(ValueError, match="Validation failed"):
            validate(analytics.STATE)


def test_even_loadout_split(local):
    def mutate(feeds, casts):
        for i in (1, 2, 3, 4):
            feeds[3 + 7 * (i - 1)]["events"][0]["seriesState"]["games"][0]["teams"][0][
                "players"
            ][0]["loadoutValue"] = 100 * i

    with local(mutate) as client:
        data = client.get("/api/v1/dashboard/overview?team=11").json()
        assert data["weapon_metrics"][5]["label"] == "Loadout < 8,250.0"
        assert [m["total"] for m in data["weapon_metrics"][5:]] == [2, 2]


def test_cache_key_includes_older_partitions(tmp_path, monkeypatch):
    import os

    monkeypatch.setattr(analytics, "STATE", tmp_path)
    for n in (1, 2):
        folder = tmp_path / str(n)
        folder.mkdir()
        marker = folder / "audit.json"
        marker.write_text("{}")
        os.utime(marker, (n, n))
    previous = analytics.revision()
    (tmp_path / "1/audit.json").unlink()
    assert previous != analytics.revision()


def test_rejected_reimport_clears_stale_partitions(local):
    def mutate(feeds, casts):
        feeds[7]["events"][0]["actor"]["id"] = "22"

    with local() as client:
        assert client.get("/api/v1/ready").json()["ready"]
        local(mutate)
        assert not client.get("/api/v1/ready").json()["ready"]
        assert not list((analytics.STATE / "12").glob("*.parquet"))
        assert client.get("/api/v1/evidence/test-map.1").status_code == 404
