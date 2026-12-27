import re

import pytest
from starlette.websockets import WebSocketDisconnect

import main
from database import listings, messages, notifications, reports, transactions, users
from routes import listings as listing_routes

PUBLIC = {
    ("GET", "/health"), ("GET", "/listings/"), ("GET", "/listings/search"), ("GET", "/listings/{id}"),
    ("POST", "/auth/login"), ("POST", "/auth/firebase-login"),
}
OPERATIONS = [
    (method.upper(), path)
    for path, methods in main.app.openapi()["paths"].items()
    for method in methods
]


@pytest.mark.parametrize("method,path", [op for op in OPERATIONS if op not in PUBLIC])
def test_every_private_route_needs_login(api, method, path):
    url = re.sub(r"\{.*?\}", "6" * 24, path)
    assert api.request(method, url).status_code == 401


@pytest.mark.parametrize("method,path", [
    op for op in OPERATIONS if op[1].startswith("/admin") or "/admin/" in op[1]
])
def test_admin_routes_refuse_ordinary_users(api, people, method, path):
    url = re.sub(r"\{.*?\}", "6" * 24, path)
    response = api.request(method, url, params={"status": "resolved"}, headers=people["stranger"])
    assert response.status_code == 403


@pytest.mark.parametrize("path", [
    "/listings/my/{}", "/offers/buyer/{}", "/offers/seller/{}", "/offers/user/{}",
    "/watchlist/{}", "/notifications/{}", "/chat/user/{}", "/chat/seller/{}/conversations",
    "/user/my-listings/{}", "/user/watchlist/{}", "/user/notifications/{}",
])
def test_private_lists_open_only_for_their_owner(api, people, path):
    url = path.format("seller@iitgn.ac.in")
    assert api.get(url, headers=people["stranger"]).status_code == 403
    assert api.get(url, headers=people["seller"]).status_code == 200


def test_only_the_seller_can_change_a_listing(api, people, listing_id):
    url = f"/listings/{listing_id}"
    assert api.put(url, json={"price": 1}, headers=people["stranger"]).status_code == 403
    assert api.delete(url, headers=people["stranger"]).status_code == 403
    assert api.put(url, json={"owner_email": "stranger@iitgn.ac.in"}, headers=people["seller"]).status_code == 400
    assert api.put(url, json={"price": 1500}, headers=people["seller"]).status_code == 200
    saved = api.get(url, headers=people["seller"]).json()
    assert (saved["price"], saved["owner_email"]) == (1500, "seller@iitgn.ac.in")
    assert api.delete(url, headers=people["seller"]).status_code == 200


def test_owner_cannot_be_chosen_when_creating(api, people):
    body = {"title": "Lamp", "price": 5, "category": "Others", "hostel": "Duven",
            "owner_email": "seller@iitgn.ac.in"}
    created = api.post("/listings/", json=body, headers=people["buyer"]).json()["id"]
    assert api.get(f"/listings/{created}", headers=people["buyer"]).json()["owner_email"] == "buyer@iitgn.ac.in"


def test_contact_details_stay_private(api, people, listing_id):
    url = f"/listings/{listing_id}"
    visitor = api.get(url).json()
    assert "contact" not in visitor and "owner_email" not in visitor
    assert "seller@" not in api.get("/listings/").text
    assert "contact" not in api.get(url, headers=people["buyer"]).json()
    assert api.get(url, headers=people["seller"]).json()["contact"] == "9999999999"

    api.put("/user/update-profile", headers=people["seller"],
            json={"full_name": "Seller", "phone": "12345", "hostel": "Aibaan"})
    seen = api.get("/user/profile/seller@iitgn.ac.in", headers=people["buyer"]).json()
    own = api.get("/user/profile/seller@iitgn.ac.in", headers=people["seller"]).json()
    assert seen["full_name"] == "Seller" and "phone" not in seen and "hostel" not in seen
    assert own["phone"] == "12345"
    assert users.find_one({"email": "buyer@iitgn.ac.in"})["phone"] == ""


def test_offer_to_review_and_outsiders_are_refused(api, people, listing_id):
    def post(path, who, **body):
        return api.post(path, json=body, headers=people[who])

    for price in (0, -50):
        assert post("/offers/create", "buyer", listing_id=listing_id, offer_price=price).status_code == 422
    assert post("/offers/create", "seller", listing_id=listing_id, offer_price=5).status_code == 400
    offer = post("/offers/create", "buyer", listing_id=listing_id, offer_price=1000).json()["offer"]
    assert offer["buyer_email"] == "buyer@iitgn.ac.in"

    for action in ("accept", "reject", "complete"):
        assert post(f"/offers/{action}", "stranger", offer_id=offer["id"]).status_code in (400, 403)
    assert post("/offers/counter", "stranger", offer_id=offer["id"], counter_price=9).status_code == 403
    assert post("/offers/counter", "seller", offer_id=offer["id"], counter_price=-1).status_code == 422
    assert post("/offers/accept", "seller", offer_id=offer["id"]).status_code == 200
    assert api.delete(f"/listings/{listing_id}", headers=people["seller"]).status_code == 400
    assert post("/offers/complete", "stranger", offer_id=offer["id"]).status_code == 403
    assert post("/offers/complete", "seller", offer_id=offer["id"]).status_code == 200

    url = f"/transactions/by-offer/{offer['id']}"
    assert api.get(url, headers=people["stranger"]).status_code == 404
    deal = api.get(url, headers=people["buyer"]).json()["id"]
    assert post("/reviews/", "stranger", transaction_id=deal, rating=1).status_code == 403
    assert post("/reviews/", "buyer", transaction_id=deal, rating=5).status_code == 200
    assert post("/reviews/", "buyer", transaction_id=deal, rating=5).status_code == 400
    reviews = api.get("/reviews/user/seller@iitgn.ac.in", headers=people["stranger"])
    assert reviews.json()["count"] == 1 and "buyer@" not in reviews.text


def test_fake_transactions_cannot_be_made_or_reviewed(api, people, listing_id):
    body = {"listing_id": listing_id, "buyer_email": "buyer@iitgn.ac.in", "seller_email": "seller@iitgn.ac.in"}
    assert api.post("/transactions/create", json=body, headers=people["buyer"]).status_code in (404, 405)
    fake = transactions.insert_one({**body, "status": "completed"}).inserted_id
    review = {"transaction_id": str(fake), "rating": 1}
    assert api.post("/reviews/", json=review, headers=people["buyer"]).status_code == 404


def test_one_person_cannot_hide_a_listing(api, people, listing_id):
    body = {"target_type": "listing", "target_id": listing_id, "reason": "x", "reporter_email": "fake@x.com"}
    statuses = [api.post("/reports/", json=body, headers=people["buyer"]).status_code for _ in range(3)]
    assert statuses == [200, 400, 400]
    assert reports.find_one()["reporter_email"] == "buyer@iitgn.ac.in"
    assert not listings.find_one().get("is_hidden")
    assert api.post("/reports/", json={**body, "target_id": "abc"}, headers=people["buyer"]).status_code == 400


def test_resolving_twice_counts_once(api, people):
    body = {"target_type": "user", "target_user_email": "seller@iitgn.ac.in", "reason": "x"}
    report = api.post("/reports/", json=body, headers=people["buyer"]).json()["report_id"]
    for _ in range(2):
        assert api.patch(f"/reports/admin/{report}?status=resolved", headers=people["admin"]).status_code == 200
    assert users.find_one({"email": "seller@iitgn.ac.in"})["valid_reports_count"] == 1


def test_hidden_listing_is_visible_only_to_owner_and_admin(api, people, listing_id):
    listings.update_one({}, {"$set": {"is_hidden": True}})
    url = f"/listings/{listing_id}"
    statuses = [api.get(url, headers=people[p]).status_code for p in ("buyer", "seller", "admin")]
    assert (api.get(url).status_code, statuses) == (404, [404, 200, 200])


def test_notification_can_be_read_only_by_its_owner(api, people):
    note = notifications.insert_one({"user_email": "seller@iitgn.ac.in", "read": False}).inserted_id
    assert api.put(f"/notifications/read/{note}", headers=people["buyer"]).status_code == 404
    assert api.put(f"/notifications/read/{note}", headers=people["seller"]).status_code == 200


def test_watchlist_belongs_to_the_signed_in_person(api, people, listing_id):
    assert api.post("/watchlist/add", json={"listing_id": listing_id}, headers=people["buyer"]).status_code == 200
    assert len(api.get("/watchlist/buyer@iitgn.ac.in", headers=people["buyer"]).json()) == 1
    url = f"/watchlist/remove?listing_id={listing_id}"
    assert api.delete(url, headers=people["stranger"]).status_code == 404
    assert api.delete(url, headers=people["buyer"]).status_code == 200


@pytest.mark.parametrize("content,status", [
    (b"MZ" * 100, 400), (b"<svg></svg>", 400), (b"", 400),
    (b"\xff\xd8\xff" + b"0" * (5 * 1024 * 1024), 413), (b"\xff\xd8\xff" + b"0" * 100, 200),
])
def test_only_small_images_can_be_uploaded(api, people, monkeypatch, content, status):
    monkeypatch.setattr(listing_routes.cloudinary.uploader, "upload",
                        lambda *a, **k: {"secure_url": "https://img.example/1.jpg"})
    response = api.post("/listings/upload-image", headers=people["seller"],
                        files={"file": ("photo.jpg", content, "image/jpeg")})
    assert response.status_code == status


# ----- Chat -----
@pytest.fixture
def chat(api, people, listing_id):
    response = api.post("/chat/conversation", json={"listing_id": listing_id}, headers=people["buyer"])
    return response.json()["conversation"]["_id"]


def token(headers):
    return headers["Authorization"].split()[1]


def test_chat_history_is_private(api, people, chat):
    url = f"/chat/conversation/{chat}/messages"
    statuses = {p: api.get(url, headers=people[p]).status_code for p in people}
    assert statuses == {"seller": 200, "buyer": 200, "stranger": 404, "admin": 404}


def test_live_chat_uses_the_real_sender(api, people, chat):
    url = f"/chat/ws/{chat}"
    with api.websocket_connect(url) as buyer, api.websocket_connect(url) as seller:
        for socket, who in ((buyer, "buyer"), (seller, "seller")):
            socket.send_json({"type": "auth", "token": token(people[who])})
            assert socket.receive_json() == {"type": "ready"}
        buyer.send_json({"content": " hello ", "sender_email": "seller@iitgn.ac.in"})
        got = seller.receive_json()
        assert (got["sender_email"], got["receiver_email"], got["content"]) == (
            "buyer@iitgn.ac.in", "seller@iitgn.ac.in", "hello")
        assert buyer.receive_json()["content"] == "hello"

        buyer.send_text("not json")
        assert "error" in buyer.receive_json()
        buyer.send_json({"content": "x" * 2001})
        assert "error" in buyer.receive_json()

        users.update_one({"email": "buyer@iitgn.ac.in"}, {"$set": {"banned": True}})
        buyer.send_json({"content": "still here"})
        assert "suspended" in buyer.receive_json()["error"]
    assert messages.count_documents({}) == 1


@pytest.mark.parametrize("first", ["stranger", "bad-token", "no-token", "list"])
def test_live_chat_refuses_outsiders(api, people, chat, first):
    message = {"stranger": {"token": token(people["stranger"])}, "bad-token": {"token": "x"},
               "no-token": {"content": "hi"}, "list": []}[first]
    with api.websocket_connect(f"/chat/ws/{chat}") as socket:
        socket.send_json(message)
        assert "error" in socket.receive_json()
        with pytest.raises(WebSocketDisconnect):
            socket.receive_json()


def test_live_chat_refuses_other_websites(api, chat):
    with pytest.raises(WebSocketDisconnect):
        with api.websocket_connect(f"/chat/ws/{chat}", headers={"origin": "https://evil.example"}):
            pass


def test_profile_counts(api, people, listing_id):
    api.post("/watchlist/add", json={"listing_id": listing_id}, headers=people["buyer"])
    api.post("/offers/create", json={"listing_id": listing_id, "offer_price": 5}, headers=people["buyer"])
    own = api.get("/user/profile/buyer@iitgn.ac.in", headers=people["buyer"]).json()
    seen = api.get("/user/profile/seller@iitgn.ac.in", headers=people["buyer"]).json()
    assert own["stats"] == {"listings": 0, "offers": 1, "watchlist": 1, "alerts": 0}
    assert seen["stats"] == {"listings": 1}
