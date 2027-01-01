import pytest
from app import analytics, coach, main
from app.ingestion import validate
from fastapi.testclient import TestClient
from sample import fixture


@pytest.fixture
def client(tmp_path, monkeypatch):
    state = tmp_path / "output"
    for m in (analytics, coach):
        monkeypatch.setattr(m, "STATE", state)
    monkeypatch.delenv("STRATOS_MODEL", raising=False)
    analytics.compute.cache_clear()
    analytics.library.cache_clear()
    with TestClient(main.app) as c:
        assert not c.get("/api/v1/ready").json()["ready"]
        assert c.get("/api/v1/catalog").json()["games"] == []
        a = fixture(tmp_path / "root", state)
        assert a["rounds"] == 4
        marker = state / "12" / "audit.json"
        before = marker.stat().st_mtime_ns
        assert a["digest"] == fixture(tmp_path / "root", state)["digest"]
        assert marker.stat().st_mtime_ns == before
        assert validate(state)["rounds"] == 4
        yield c
    analytics.compute.cache_clear()
    analytics.library.cache_clear()


def test_api(client):
    f = {"team": "11", "map": "lotus", "side": "defender", "ability": "trapwire"}
    path = "/api/v1/dashboard/overview"
    data = client.get(path, params=f).json()
    assert data["metrics"][1]["hits"] == 3
    assert data["metrics"][3]["hits"] == 4
    assert data["weapon_metrics"][2]["hits"] == 4
    assert data["weapon_metrics"][4]["hits"] == 3
    assert (
        len(next(p for p in data["patterns"] if p["skill"] == "trapwire")["event_ids"])
        == 4
    )
    assert data["matched"] == 4 and data["patterns"][0]["hits"] == 4
    assert client.get(path, params={**f, "side": "attacker"}).json()["rounds"] == []
    assert client.get(path, params={**f, "side": "invalid"}).status_code == 422
    assert client.get("/api/v1/evidence/test-map.8").status_code == 404
    replay = client.get("/api/v1/evidence/test-map.2").json()
    assert replay["score"]["11"] == 1
    with client.websocket_connect(
        "/api/v1/replay/test-map/stream?number=2&speed=10"
    ) as socket:
        assert socket.receive_json() == replay["events"][0]
    answer = client.post(
        "/api/v1/assistant/query",
        json=dict(filters=f, question="Who holds the operator?"),
    ).json()
    assert answer["mode"] == "Rules" and "North1" in answer["text"]
    r = client.post("/api/v1/reports", json=dict(filters=f, title="Test")).json()
    url = "/api/v1/reports/" + r["id"]
    assert client.patch(url, json={"text": "review"}).json()["notes"] == "review"
    assert client.delete(url).json()["deleted"]
    assert client.get(url).status_code == 404


def test_missing_supplement(tmp_path):
    a = fixture(tmp_path / "root", tmp_path / "state", True)
    assert not a["supplement"] and a["quality"] == {"unmatched": 8}


def test_map_health(client):
    response = client.get("/api/v1/data/maps")
    assert response.status_code == 200
    row = response.json()[0]
    assert row["slug"] == "lotus" and row["rounds"] == 4
    assert 0 <= row["origins"] <= row["casts"]
    assert row["located"] == row["origins"] + row["positions"] + row["kills"]
    assert 0 <= row["outside"] <= row["located"]


def test_agent_health_and_canonical_filters(client):
    analytics.agent_health.cache_clear()
    rows = client.get("/api/v1/data/agents").json()
    cypher = next(r for r in rows if r["agent"] == "cypher")
    assert cypher["games"] == 1 and cypher["appearances"] == 2 and cypher["rounds"] == 4
    assert len(cypher["abilities"]) == 1
    trap = cypher["abilities"][0]
    assert trap["target"] == "trapwire" and trap["mapped"]
    assert trap["casts"] == 8 and trap["origins"] == 8
    assert next(r for r in rows if r["agent"] == "jett")["abilities"] == []
    a = client.get(
        "/api/v1/dashboard/overview", params={"team": "11", "agent": "Cypher"}
    ).json()
    assert a["cast_count"] == 4 and len(a["rounds"]) == 4
    absent = client.get(
        "/api/v1/dashboard/overview", params={"team": "11", "agent": "unseen"}
    ).json()
    assert absent["rounds"] == [] and absent["cast_count"] == 0
    # Even an empty agent selection retains the team's eligible game for picks.
    assert absent["agent_metrics"] == a["agent_metrics"]
    cypher_pick = next(m for m in a["agent_metrics"] if m["label"] == "Cypher")
    assert cypher_pick["hits"] == cypher_pick["total"] == 1
    analytics.agent_health.cache_clear()
