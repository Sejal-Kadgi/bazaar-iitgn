import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

import constants
from database import conversations, db, listings, offers, transactions, users
from indexes import create_indexes

SELLER, BUYER = "seller@iitgn.ac.in", "buyer@iitgn.ac.in"


@pytest.fixture
def act(api, people):
    def send(who, action, expected=200, **body):
        response = api.post(f"/offers/{action}", json=body, headers=people[who])
        assert response.status_code == expected, response.text
        return response.json().get("offer")

    return send


@pytest.fixture
def offer(act, listing_id):
    return act("buyer", "create", listing_id=listing_id, offer_price=1000)


def alerts(api, people, who):
    email = users.find_one({"email": {"$regex": "^boss" if who == "admin" else f"^{who}"}})["email"]
    data = api.get(f"/notifications/{email}", headers=people[who]).json()
    return [item["message"] for item in data]


def item_status(listing_id):
    return listings.find_one()["status"]


def test_both_people_see_each_step(api, people, act, offer):
    assert "New offer of ₹1000 for 'Cycle'" in alerts(api, people, "seller")
    act("seller", "counter", offer_id=offer["id"], counter_price=1500)
    assert "Counter-offer of ₹1500 for 'Cycle'" in alerts(api, people, "buyer")
    act("buyer", "accept", offer_id=offer["id"])
    assert "Your offer of ₹1500 for 'Cycle' was accepted" in alerts(api, people, "seller")
    act("seller", "complete", offer_id=offer["id"])
    assert "The trade for 'Cycle' was completed at ₹1500" in alerts(api, people, "buyer")


def test_offers_name_the_item_and_whose_turn_it_is(offer):
    assert (offer["listing_title"], offer["last_by"]) == ("Cycle", BUYER)


def test_losing_buyers_are_told(api, people, act, offer, listing_id):
    act("stranger", "create", listing_id=listing_id, offer_price=900)
    act("seller", "accept", offer_id=offer["id"])
    assert "'Cycle' was reserved for another buyer" in alerts(api, people, "stranger")
    assert offers.find_one({"buyer_email": "stranger@iitgn.ac.in"})["status"] == "rejected"


@pytest.mark.parametrize("who", ["buyer", "seller"])
def test_cancelled_deal_frees_the_item(api, people, act, offer, listing_id, who):
    act("seller", "accept", offer_id=offer["id"])
    assert item_status(listing_id) == "reserved"
    act("stranger", "cancel", 403, offer_id=offer["id"])
    cancelled = act(who, "cancel", offer_id=offer["id"], reason="No-show")
    assert (cancelled["status"], item_status(listing_id)) == ("cancelled", "available")
    other = "seller" if who == "buyer" else "buyer"
    assert "The deal for 'Cycle' was cancelled. Reason: No-show" in alerts(api, people, other)

    act("seller", "complete", 400, offer_id=offer["id"])
    second = act("stranger", "create", listing_id=listing_id, offer_price=800)
    act("seller", "accept", offer_id=second["id"])
    act("buyer", "cancel", 400, offer_id=offer["id"])
    assert item_status(listing_id) == "reserved"


def test_buyer_can_withdraw_and_offer_again(act, offer, listing_id):
    act("buyer", "create", 400, listing_id=listing_id, offer_price=5)
    assert act("buyer", "reject", offer_id=offer["id"])["status"] == "withdrawn"
    act("buyer", "create", listing_id=listing_id, offer_price=1100)


def test_seller_can_reject(act, offer):
    assert act("seller", "reject", offer_id=offer["id"])["status"] == "rejected"


def test_nobody_can_act_out_of_turn(act, offer):
    act("buyer", "accept", 400, offer_id=offer["id"])
    act("buyer", "counter", 400, offer_id=offer["id"], counter_price=5)


def test_contact_is_shared_only_during_a_deal(api, people, act, offer):
    def seen(who, side, email):
        return api.get(f"/offers/{side}/{email}", headers=people[who]).json()[0].get("seller_contact")

    assert seen("buyer", "buyer", BUYER) is None
    act("seller", "accept", offer_id=offer["id"])
    assert seen("buyer", "buyer", BUYER) == "9999999999"
    act("seller", "complete", offer_id=offer["id"])
    assert seen("buyer", "buyer", BUYER) is None


def test_only_one_of_many_buyers_can_win(api, login, people, listing_id):
    attempts = []
    for n in range(20):
        headers = login(f"buyer{n}@iitgn.ac.in")
        made = api.post("/offers/create", json={"listing_id": listing_id, "offer_price": 10}, headers=headers)
        offer_id = made.json()["offer"]["id"]
        api.post("/offers/counter", json={"offer_id": offer_id, "counter_price": 20}, headers=people["seller"])
        attempts.append((offer_id, headers))

    def accept(attempt):
        return api.post("/offers/accept", json={"offer_id": attempt[0]}, headers=attempt[1]).status_code

    with ThreadPoolExecutor(20) as pool:
        codes = list(pool.map(accept, attempts))
    assert codes.count(200) == 1, codes
    assert offers.count_documents({"status": "accepted"}) == 1


def test_completing_twice_counts_once(api, people, act, offer):
    act("seller", "accept", offer_id=offer["id"])

    def complete(who):
        return api.post("/offers/complete", json={"offer_id": offer["id"]}, headers=people[who]).status_code

    with ThreadPoolExecutor(2) as pool:
        assert sorted(pool.map(complete, ["seller", "buyer"]))[0] == 200
    assert transactions.count_documents({}) == 1
    assert [u["completed_trades"] for u in users.find({"email": {"$in": [SELLER, BUYER]}})] == [1, 1]


# ----- Listings -----
def set_status(api, people, listing_id, status, who="seller"):
    return api.put(f"/listings/{listing_id}/status", json={"status": status}, headers=people[who]).status_code


def test_marking_sold_hides_item_and_closes_offers(api, people, offer, listing_id):
    assert set_status(api, people, listing_id, "sold", "stranger") == 403
    assert set_status(api, people, listing_id, "reserved") == 422
    assert set_status(api, people, listing_id, "sold") == 200
    assert api.get("/listings/").json() == []
    assert len(api.get(f"/listings/my/{SELLER}", headers=people["seller"]).json()) == 1
    assert "'Cycle' has been sold" in alerts(api, people, "buyer")
    assert set_status(api, people, listing_id, "available") == 200
    assert len(api.get("/listings/").json()) == 1


def test_status_cannot_break_a_deal(api, people, act, offer, listing_id):
    act("seller", "accept", offer_id=offer["id"])
    assert set_status(api, people, listing_id, "sold") == 400
    act("seller", "complete", offer_id=offer["id"])
    assert set_status(api, people, listing_id, "available") == 400


def test_deleting_an_item_tells_buyers(api, people, offer, listing_id):
    assert api.delete(f"/listings/{listing_id}", headers=people["seller"]).status_code == 200
    assert "'Cycle' was removed by the seller" in alerts(api, people, "buyer")
    seen = api.get(f"/offers/buyer/{BUYER}", headers=people["buyer"]).json()[0]
    assert (seen["listing_title"], seen["listing_exists"], seen["status"]) == ("Cycle", False, "rejected")


@pytest.mark.parametrize("change", [{"category": "Spaceships"}, {"hostel": "aibaan hostel"}])
def test_category_and_location_come_from_the_list(api, people, listing_id, change):
    assert api.put(f"/listings/{listing_id}", json=change, headers=people["seller"]).status_code == 422


def test_frontend_and_backend_lists_match():
    text = (Path(__file__).parents[2] / "frontend/lib/constants.js").read_text()

    def js_list(name):
        return re.findall(r'"([^"]+)"', re.search(rf"{name} = \[(.*?)\]", text, re.S).group(1))

    assert js_list("CATEGORIES") == constants.CATEGORIES
    assert js_list("PICKUP_POINTS") == constants.PICKUP_POINTS
    assert f"MAX_PHOTOS = {constants.MAX_PHOTOS};" in text


def test_newest_items_come_first_with_dates(api, people, listing_id):
    body = {"title": "Lamp", "price": 5, "category": "Others", "hostel": "Duven"}
    api.post("/listings/", json=body, headers=people["seller"])
    data = api.get("/listings/").json()
    assert [item["title"] for item in data] == ["Lamp", "Cycle"]
    listings.update_many({}, {"$unset": {"created_at": ""}})
    assert all(item["created_at"] for item in api.get("/listings/").json())


# ----- Inbox -----
def test_inbox_shows_unread_messages_until_opened(api, people, listing_id):
    chat = api.post("/chat/conversation", json={"listing_id": listing_id}, headers=people["buyer"])
    chat_id = chat.json()["conversation"]["_id"]

    def inbox(who, email):
        data = api.get(f"/chat/user/{email}", headers=people[who]).json()["conversations"][0]
        return data["listing_title"], data["other_email"], data["my_role"], data["unread"]

    def token(who):
        return people[who]["Authorization"].split()[1]

    with api.websocket_connect(f"/chat/ws/{chat_id}") as buyer:
        buyer.send_json({"type": "auth", "token": token("buyer")})
        buyer.receive_json()
        for text in ("hello", "still there?"):
            buyer.send_json({"content": text})
            buyer.receive_json()
        assert inbox("seller", SELLER) == ("Cycle", BUYER, "seller", 2)
        assert inbox("buyer", BUYER) == ("Cycle", SELLER, "buyer", 0)

        api.get(f"/chat/conversation/{chat_id}/messages", headers=people["seller"])
        assert inbox("seller", SELLER)[3] == 0

        # Nothing is unread while the other person is looking at the chat
        with api.websocket_connect(f"/chat/ws/{chat_id}") as seller:
            seller.send_json({"type": "auth", "token": token("seller")})
            seller.receive_json()
            buyer.send_json({"content": "hi again"})
            buyer.receive_json()
        assert inbox("seller", SELLER)[3] == 0
    assert conversations.find_one()["last_message"] == "hi again"


def test_indexes_can_be_created_repeatedly():
    create_indexes(db)
    create_indexes(db)
    assert db.users.index_information()["email_1"]["unique"]


def test_offers_and_chats_show_the_item(api, people, listing_id):
    photo = "https://res.cloudinary.com/demo/image/upload/v1/a.jpg"
    api.put(f"/listings/{listing_id}", json={"images": [photo, photo + "2"]}, headers=people["seller"])
    api.post("/offers/create", json={"listing_id": listing_id, "offer_price": 5}, headers=people["buyer"])
    api.post("/chat/conversation", json={"listing_id": listing_id}, headers=people["buyer"])

    offer = api.get(f"/offers/buyer/{BUYER}", headers=people["buyer"]).json()[0]
    assert (offer["listing_image"], "contact" in offer) == (photo, False)

    def chat():
        return api.get(f"/chat/user/{BUYER}", headers=people["buyer"]).json()["conversations"][0]

    assert (chat()["listing_image"], chat()["listing_status"]) == (photo, "available")
    assert chat()["listing_price"] > 0
    api.delete(f"/listings/{listing_id}", headers=people["seller"])
    assert (chat()["listing_title"], chat()["listing_price"]) == ("Removed item", None)
