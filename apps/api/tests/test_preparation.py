from app import analytics
from app import preparation as prep
from app.main import app
from fastapi.testclient import TestClient
from sample import fixture


def test_evidence_and_holdout():
    pool = {str(i): str(i // 3) for i in range(30)}
    hits = {str(i): [] for i in range(16)}
    result = prep.screen(pool, hits, {"7", "8", "9"})
    assert result["discovery"]["total"] == 21
    assert result["validation"]["total"] == 9
    assert result["validation"]["rate"] == 0
    assert prep.stats(pool, set(hits))["ci"] is not None
    assert prep.stats(pool, set(pool))["ci"] is None
    assert prep.stats({}, set())["rate"] is None
    assert prep.percentile(0.5, [0.2, 0.4, 0.5, 0.8, 1]) == 0.5
    assert prep.percentile(0.5, [0.2, 0.3]) is None
    assert prep.exceptions({"a": "1", "b": "1", "c": "2"}, {"a": []}, {"c"}) == ["b"]


def test_prepare(tmp_path, monkeypatch):
    monkeypatch.setattr(analytics, "STATE", tmp_path / "state")
    monkeypatch.setattr(prep, "STATE", analytics.STATE)
    fixture(tmp_path / "input", analytics.STATE)
    scope = dict(team="22", opponent="11", map="lotus", minimum=3)
    with TestClient(app) as client:

        def report(**kw):
            return client.post("/api/v1/preparation", json={**scope, **kw})

        data = report().json()
        target = data["rival"]
        assert len(target["rounds"]) == 4 and not data["past"]["rounds"]
        assert target["dna"][4]["hits"] == 4 and data["ours"]["dna"][4]["hits"] == 0
        assert target["dna"][5]["hits"] == 4
        assert target["dna"][5]["ci"] is None
        assert not report(minimum=10).json()["rival"]["findings"]
        assert not report(side="attacker").json()["rival"]["rounds"]
        assert not report(map="absent").json()["rival"]["points"]
        assert report(team="11").status_code == 422
        assert report(since="2026-02-01", until="2026-01-01").status_code == 422
        assert report(previous_end="2026-01-31").status_code == 422
        assert (
            client.post("/api/v1/preparation/peers", json=scope).json()[0]["value"]
            is None
        )
        origin = next(f for f in target["findings"] if f["kind"] == "Origin")
        assert origin["total"] == origin["hits"] == 4
        assert origin["exceptions"] == []
        assert origin["strength"] == "Limited evidence"
        for rid in origin["refs"]:
            events = client.get("/api/v1/evidence/" + rid).json()["events"]
            assert any(
                e["eid"] in origin["events"] and e["actor"] == origin["player"]
                for e in events
            )
        assert report(player="110").json()["rival"]["dna"][5]["hits"] == 0
        assert not report(agent="invalid").json()["rival"]["rounds"]
        assert report().json() == data


def test_series_comparison():
    def period(hits):
        return dict(
            total=100,
            rate=hits / 10,
            history=[dict(hits=hits, total=10) for _ in range(10)],
        )

    assert prep.compare_windows(period(1), period(1))["adjusted"] == 1
    assert prep.compare_windows(period(1), period(9))["adjusted"] < 0.05
    assert prep.compare_windows({"total": 0}, period(2))["adjusted"] is None


def test_release_diff():
    from app.management import compare_index

    assert compare_index("series_id\n123\n456\n", {"456", "789"}) == {
        "indexed": 2,
        "new": 1,
        "absent": 1,
    }
    with TestClient(app) as client:
        assert client.post("/api/v1/dataset/release").status_code == 403
