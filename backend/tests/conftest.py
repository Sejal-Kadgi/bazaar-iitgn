import os
import sys
from pathlib import Path

import mongomock
import pymongo
import pytest

# Tests never touch a real database. These must be set before the app is imported,
# and they take priority over anything in backend/.env.
os.environ["MONGO_URI"] = "mongodb://localhost:27017"
os.environ["MONGO_DB_NAME"] = "bazaar_test"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:3000, https://example.com/"
os.environ["SESSION_SECRET"] = "test-only-secret-that-is-long-enough-1234"
os.environ["FIREBASE_PROJECT_ID"] = "bazaar-test"
os.environ["ADMIN_EMAILS"] = "Boss@example.com, second@example.com"

# An in-memory database replaces MongoDB for the whole test run.
pymongo.MongoClient = mongomock.MongoClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import auth  # noqa: E402
import main  # noqa: E402
from database import db  # noqa: E402
import limits  # noqa: E402
from routes import auth as auth_routes  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(autouse=True)
def empty_database():
    for name in db.list_collection_names():
        db[name].delete_many({})
    auth_routes.failed_logins.clear()
    limits.recent.clear()


@pytest.fixture
def api():
    # Entering the client runs every request and chat in one event loop, as a real server does
    with TestClient(main.app) as client:
        yield client


@pytest.fixture
def google(monkeypatch):
    """Pretend Google confirmed an email. Real checks are in test_google_token.py."""

    def sign_in(api, email, verified=True, name="Test Person"):
        monkeypatch.setattr(
            auth_routes,
            "verify_google_login",
            lambda token: {"email": email, "email_verified": verified, "name": name},
        )
        return api.post("/auth/firebase-login", json={"id_token": "x"})

    return sign_in


@pytest.fixture
def login(api, google):
    """Sign in and return the headers that identify that person."""

    def sign_in(email):
        response = google(api, email)
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['token']}"}

    return sign_in


@pytest.fixture
def people(login):
    return {
        "seller": login("seller@iitgn.ac.in"),
        "buyer": login("buyer@iitgn.ac.in"),
        "stranger": login("stranger@iitgn.ac.in"),
        "admin": login("boss@example.com"),
    }


@pytest.fixture
def listing_id(api, people):
    response = api.post(
        "/listings/",
        json={"title": "Cycle", "price": 2000, "category": "Cycles", "hostel": "Aibaan",
              "contact": "9999999999"},
        headers=people["seller"],
    )
    assert response.status_code == 200, response.text
    return response.json()["id"]
