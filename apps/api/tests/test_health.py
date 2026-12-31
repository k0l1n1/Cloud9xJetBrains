from app.main import app
from fastapi.testclient import TestClient


def test_health() -> None:
    assert TestClient(app).get("/api/v1/health").json() == {"status": "ok"}
