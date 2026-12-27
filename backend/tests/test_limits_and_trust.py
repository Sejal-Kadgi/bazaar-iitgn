from datetime import datetime, timedelta

import pytest

import limits
from trust import trust_label, trust_score


def test_too_many_reports_are_refused_until_time_passes(api, people, listing_id, monkeypatch):
    def send(who="buyer"):
        body = {"target_type": "listing", "target_id": listing_id, "reason": "Fake"}
        return api.post("/reports/", json=body, headers=people[who]).status_code

    first = [send() for _ in range(limits.LIMITS["reports"][0])]
    assert 429 not in first
    assert send() == 429
    assert send("stranger") == 200  # other people are not affected

    later = limits.time.monotonic() + limits.HOUR + 1
    monkeypatch.setattr(limits.time, "monotonic", lambda: later)
    assert send() != 429


@pytest.mark.parametrize("name,method,path,body", [
    ("listings", "POST", "/listings/", {"title": "A", "price": 1, "category": "Books", "hostel": "Duven"}),
    ("offers", "POST", "/offers/create", {"listing_id": "{id}", "offer_price": 5}),
    ("chats", "POST", "/chat/conversation", {"listing_id": "{id}"}),
])
def test_each_action_has_its_own_limit(api, people, listing_id, monkeypatch, name, method, path, body):
    monkeypatch.setitem(limits.LIMITS, name, (1, limits.HOUR))
    body = {key: listing_id if value == "{id}" else value for key, value in body.items()}
    codes = [api.request(method, path, json=body, headers=people["buyer"]).status_code for _ in range(2)]
    assert codes == [200, 429]


def test_fast_chat_messages_are_slowed_down(api, people, listing_id, monkeypatch):
    monkeypatch.setitem(limits.LIMITS, "messages", (2, limits.MINUTE))
    chat = api.post("/chat/conversation", json={"listing_id": listing_id}, headers=people["buyer"])
    token = people["buyer"]["Authorization"].split()[1]
    with api.websocket_connect(f"/chat/ws/{chat.json()['conversation']['_id']}") as socket:
        socket.send_json({"type": "auth", "token": token})
        assert socket.receive_json() == {"type": "ready"}
        replies = []
        for _ in range(3):
            socket.send_json({"content": "hi"})
            replies.append(socket.receive_json())
    assert ["error" in reply for reply in replies] == [False, False, True]


def test_trust_score():
    new = {"email": "a@iitgn.ac.in", "email_verified": True, "created_at": datetime.utcnow()}
    old = {**new, "created_at": datetime.utcnow() - timedelta(days=2000)}
    assert trust_score(new, 0) == 10
    assert trust_score(old, 0) == 30
    assert trust_label(30) == "New Seller"  # time alone does not earn trust
    assert trust_score(new, 3) == 28
    assert trust_score({**new, "valid_reports_count": 1}, 3) == 23
    assert trust_score({**new, "valid_reports_count": 9}, 0) == 0
    assert trust_score(old, 50) == 100
    assert trust_score({**new, "email": "x@example.com"}, 0) == 0


def test_only_completed_deals_count_and_both_pages_agree(api, people, listing_id):
    offer = api.post("/offers/create", json={"listing_id": listing_id, "offer_price": 5},
                     headers=people["buyer"]).json()["offer"]

    def scores():
        profile = api.get("/user/profile/seller@iitgn.ac.in", headers=people["buyer"]).json()
        reputation = api.get("/reputation/seller@iitgn.ac.in", headers=people["buyer"]).json()
        return profile["karma"]["score"], reputation["karma_score"]

    api.post("/offers/accept", json={"offer_id": offer["id"]}, headers=people["seller"])
    assert scores() == (10, 10)
    done = api.post("/offers/complete", json={"offer_id": offer["id"]}, headers=people["seller"])
    assert done.status_code == 200, done.text
    assert scores() == (16, 16)
