import pytest
from fastapi.testclient import TestClient
from pymongo.errors import ServerSelectionTimeoutError

import config
import main
from scripts.check_data import build_report

api = TestClient(main.app)


class FakeAdmin:
    def __init__(self, error=None):
        self.error = error

    def command(self, name):
        if self.error:
            raise self.error
        return {"ok": 1}


class FakeClient:
    def __init__(self, error=None):
        self.admin = FakeAdmin(error)


def test_missing_setting_gives_clear_error(monkeypatch):
    monkeypatch.setenv("MONGO_URI", "  ")
    with pytest.raises(RuntimeError, match="MONGO_URI is not set"):
        config.require_env("MONGO_URI")


def test_origins_are_split_and_cleaned():
    assert config.ALLOWED_ORIGINS == ["http://localhost:3000", "https://example.com"]


@pytest.mark.parametrize(
    "origin,allowed",
    [("http://localhost:3000", True), ("https://not-allowed.example", False)],
)
def test_cors_follows_settings(origin, allowed):
    response = api.options(
        "/listings/",
        headers={"Origin": origin, "Access-Control-Request-Method": "GET"},
    )
    assert (response.headers.get("access-control-allow-origin") == origin) is allowed


def test_health_ok(monkeypatch):
    monkeypatch.setattr(main, "client", FakeClient())
    response = api.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_reports_database_failure_without_details(monkeypatch):
    error = ServerSelectionTimeoutError("private-host.example")
    monkeypatch.setattr(main, "client", FakeClient(error))
    response = api.get("/health")
    assert response.status_code == 503
    assert "private-host" not in response.text


class FakeCollection:
    """Only offers read methods, so any attempt to write fails the test."""

    def __init__(self, docs):
        self.docs = docs

    def find(self, query, projection):
        return list(self.docs)


def test_data_report_finds_problems():
    data = {
        "users": [
            {"email": "a@iitgn.ac.in", "role": "admin"},
            {"email": "A@iitgn.ac.in", "auth_provider": "both"},
        ],
        "listings": [{"_id": 1, "hostel": "Aibaan"}],
        "notifications": [{"user_id": "a@iitgn.ac.in"}],
        "watchlist": [{"user_email": "a@iitgn.ac.in", "listing_id": "1"}] * 2,
    }
    names = ["users", "listings", "offers", "transactions", "reviews", "watchlist",
             "notifications", "reports", "conversations", "messages"]
    report = build_report({name: FakeCollection(data.get(name, [])) for name in names})

    assert report["counts"]["users"] == 2
    assert report["admins"] == ["a@iitgn.ac.in"]
    assert report["google_accounts_with_password"] == ["A@iitgn.ac.in"]
    assert report["duplicate_user_emails"] == 1
    assert report["duplicate_watchlist_entries"] == 1
    assert report["listings_without_created_at"] == 1
    assert report["notifications_without_user_email"] == 1
