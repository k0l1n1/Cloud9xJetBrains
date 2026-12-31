"""Synthetic regression coverage for the full dataset deployment."""

import json
from copy import deepcopy

from app import analytics, coach, main, management
from app.grid import cast_info, records
from app.ingestion import VERSION
from fastapi.testclient import TestClient
from sample import fixture


def test_supplement_fields():
    fields = cast_info(
        {
            "game_id": "a",
            "occurred_at": "time",
            "player_id": "p",
            "ability": "smoke",
            "slot": "A",
            "charges_consumed": 2,
            "quality": "ok",
            "interpolated": {
                "position": {"x": 1, "y": 2, "z": 3},
                "view": {"x": 4, "y": 5, "z": 6},
                "velocity": {"x": 7, "y": 8, "z": 9},
            },
        },
        {"actor": {"id": "p"}, "target": {"id": "smoke"}},
        "a",
        "time",
    )
    assert [fields[k] for k in ["slot", "charges", "z", "dz", "vx", "vy", "vz"]] == [
        "A",
        2,
        3,
        6,
        7,
        8,
        9,
    ]
    fields = cast_info(
        {
            "game_id": "a",
            "occurred_at": "time",
            "player_id": "p",
            "quality": "missing_both",
            "slot": "A",
        },
        {"actor": {"id": "p"}},
        "a",
        "time",
    )
    assert fields == {"quality": "missing_both", "slot": "A", "charges": None}


def test_projected_state_and_fallback(tmp_path):
    root = tmp_path / "root"
    state = tmp_path / "state"

    def full(feeds, casts):
        # Irrelevant partial updates overwritten by a subsequent full snapshot.
        feeds[4]["events"][0]["seriesState"] = {
            "games": [{"id": "test-map", "teams": []}]
        }

    result = fixture(root, state, mutate=full)
    assert result["projected"]
    raw = list(records(root / "feed"))
    compact = list(records(root / "feed", True))
    for a, b in zip(raw, compact, strict=True):
        if a["events"][0]["type"] == "round-ended-freezetime":
            assert a == b

    def partial(feeds, casts):
        feeds[3]["events"][0].update(includesFullState=False, seriesState={})

    other = fixture(root, state, mutate=partial)
    assert not other["projected"] and other["events"] == result["events"]


def test_routes_and_metrics(tmp_path, monkeypatch):
    state = tmp_path / "state"
    for m in (management, analytics, coach):
        monkeypatch.setattr(m, "STATE", state)
    monkeypatch.setattr(management, "HOME", None)
    monkeypatch.setattr(management, "_cached", None)

    def modify(feeds, casts):
        series = deepcopy(feeds[-2]["events"][0])
        series.update(
            type="team-won-series",
            action="won",
            actor=dict(type="team", id="11"),
            target=dict(type="series", id="12"),
            id="winner",
        )
        end = deepcopy(series)
        end.update(
            id="ended",
            type="series-ended-game",
            action="ended",
            actor=dict(type="series", id="12"),
            target=dict(type="game", id="test-map"),
        )
        feeds[-2]["events"].extend([end, series])

    fixture(tmp_path / "root", state, mutate=modify)
    with TestClient(main.app) as client:
        url = "/api/v1/dataset/"
        stats = client.get(url + "status").json()
        assert stats["players"] == 10 and stats["teams"] == 2 and stats["casts"] == 8
        assert not stats["managed"]
        assert client.post(url + "resume").status_code == 403
        assert client.post(url + "run-anything").status_code == 422
        assert (
            client.post(
                url + "validate",
                headers={"origin": "https://example.org", "x-stratos-local": "1"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                url + "retry",
                headers={"origin": "http://localhost:3127", "x-stratos-local": "1"},
            ).status_code
            == 409
        )
        result = client.get("/api/v1/dashboard/overview?team=11").json()
        assert result["series_metric"]["hits"] == result["series_metric"]["total"] == 1
        assert len(result["agent_metrics"]) == 5
        away = client.get("/api/v1/dashboard/overview?team=22").json()
        assert away["cast_count"] == 4 and all(
            r["opening"] is False for r in away["rounds"]
        )
        assert all(e["team"] == "22" for e in away["points"])
        assert len(client.get("/api/v1/evidence/test-map.1").json()["events"]) == 7
        report = client.post(
            "/api/v1/reports", json={"filters": {"team": "11"}, "title": "Test"}
        ).json()
        assert "4 eligible rounds" in report["lines"][1]
        assert (
            client.get("/api/v1/catalog").json()["games"][0]["tournament"]
            in report["lines"][1]
        )
        assert all(m["hits"] == m["total"] == 1 for m in result["agent_metrics"])


def test_missing_input_cannot_stay_verified(tmp_path, monkeypatch):
    state = tmp_path / "state"
    root = tmp_path / "starter"
    result = fixture(root, state)
    sid = result["sid"]
    for module in (analytics, management):
        monkeypatch.setattr(module, "STATE", state)
    monkeypatch.setattr(management, "HOME", tmp_path)
    monkeypatch.setattr(management, "DATA", root)
    monkeypatch.setattr(
        management,
        "index",
        lambda *_: [{"series_id": sid, "file": "feed", "ability_supplement": ""}],
    )
    for kind, status in [("series", "verified"), ("inputs", "downloaded")]:
        path = tmp_path / "checkpoints" / kind / (sid + ".json")
        path.parent.mkdir(parents=True)
        path.write_text(
            json.dumps({"status": status, "version": VERSION, "revision": "test"})
        )
    assert management.snapshot()["validation"] == "Verified"
    (root / "feed").rename(root / "moved")
    data = management.snapshot()
    assert data["remaining"] == 1 and data["verified"] == 0
    assert data["validation"] == "Needs attention"
