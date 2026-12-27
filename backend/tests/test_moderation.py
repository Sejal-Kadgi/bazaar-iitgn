import pytest

from database import listings, notifications, offers, reports, users

SELLER = "seller@iitgn.ac.in"


@pytest.fixture
def report(api, login):
    def send(person, listing_id=None, email="", expected=200, **extra):
        body = {"target_type": "listing" if listing_id else "user", "target_id": listing_id or "",
                "target_user_email": email, "reason": "Fake or misleading", **extra}
        response = api.post("/reports/", json=body, headers=login(f"{person}@iitgn.ac.in"))
        assert response.status_code == expected, response.text
        return response.json().get("report_id")

    return send


@pytest.fixture
def admin(api, people):
    def call(method, path, expected=200, who="admin", **options):
        response = api.request(method, path, headers=people[who], **options)
        assert response.status_code == expected, response.text
        return response.json()

    return call


def user_id(name):
    return str(users.find_one({"email": f"{name}@iitgn.ac.in"})["_id"])


def alerts(name="seller"):
    return [n["message"] for n in notifications.find({"user_email": f"{name}@iitgn.ac.in"})]


def on_home(api):
    return [item["title"] for item in api.get("/listings/").json()]


def test_three_open_reports_hide_an_item_and_tell_the_seller(api, people, report, listing_id):
    report("a", listing_id)
    report("b", listing_id)
    assert on_home(api) == ["Cycle"]
    report("c", listing_id)
    report("d", listing_id)
    assert on_home(api) == []
    assert len([m for m in alerts() if "was hidden" in m]) == 1
    mine = api.get(f"/listings/my/{SELLER}", headers=people["seller"]).json()
    assert [item["is_hidden"] for item in mine] == [True]


def test_dismissed_reports_stop_counting(api, admin, report, listing_id):
    for person in ("a", "b"):
        admin("PATCH", f"/reports/admin/{report(person, listing_id)}?status=dismissed")
    assert listings.find_one()["report_count"] == 0
    report("c", listing_id)
    assert (listings.find_one()["report_count"], on_home(api)) == (1, ["Cycle"])


def test_unhiding_shows_the_item_and_closes_its_reports(api, admin, report, listing_id):
    for person in "abc":
        report(person, listing_id)
    admin("PUT", f"/admin/listing/unhide/{listing_id}")
    assert on_home(api) == ["Cycle"]
    assert {r["status"] for r in reports.find()} == {"dismissed"}
    assert "'Cycle' is visible again" in alerts()
    report("d", listing_id)
    assert on_home(api) == ["Cycle"]


def test_admin_can_hide_an_item_and_no_deal_can_start(api, people, admin, listing_id):
    offer = admin("POST", "/offers/create", who="buyer",
                  json={"listing_id": listing_id, "offer_price": 500})["offer"]
    admin("PUT", f"/admin/listing/hide/{listing_id}", json={"reason": "Not allowed here"})
    assert "'Cycle' was hidden. Reason: Not allowed here" in alerts()
    admin("GET", f"/listings/{listing_id}", 404, who="buyer")
    admin("POST", "/offers/accept", 409, who="seller", json={"offer_id": offer["id"]})
    assert listings.find_one()["status"] == "available"


@pytest.mark.parametrize("accepted", [True, False])
def test_deleting_an_item_ends_its_offers_and_reports(admin, report, listing_id, accepted):
    report("a", listing_id)
    offer = admin("POST", "/offers/create", who="buyer",
                  json={"listing_id": listing_id, "offer_price": 500})["offer"]
    if accepted:
        admin("POST", "/offers/accept", who="seller", json={"offer_id": offer["id"]})
    admin("DELETE", f"/admin/listing/{listing_id}", params={"reason": "Scam"})

    assert offers.find_one()["status"] == ("cancelled" if accepted else "rejected")
    assert any("removed" in message for message in alerts("buyer"))
    assert "'Cycle' was removed by an admin. Reason: Scam" in alerts()
    shown = admin("GET", "/reports/admin/all")["reports"][0]
    assert (shown["status"], shown["target_title"], shown["listing_exists"]) == ("resolved", "Cycle", False)
    admin("DELETE", f"/admin/listing/{listing_id}", 404)


def test_suspending_blocks_the_person_and_hides_their_items(api, admin, listing_id):
    admin("PUT", f"/admin/user/flag/{user_id('seller')}", json={"reason": "Scams"})
    assert on_home(api) == []
    admin("GET", f"/listings/{listing_id}", 404, who="buyer")
    admin("POST", "/offers/create", 404, who="buyer", json={"listing_id": listing_id, "offer_price": 5})
    admin("GET", f"/listings/my/{SELLER}", 403, who="seller")

    admin("PUT", f"/admin/user/unflag/{user_id('seller')}")
    assert on_home(api) == ["Cycle"]
    admin("GET", f"/listings/my/{SELLER}", who="seller")


def test_restoring_a_person_keeps_a_hidden_item_hidden(api, admin, listing_id):
    admin("PUT", f"/admin/listing/hide/{listing_id}")
    for action in ("flag", "unflag"):
        admin("PUT", f"/admin/user/{action}/{user_id('seller')}")
    assert on_home(api) == []


def test_reopening_a_report_removes_its_penalty(admin, report):
    path = f"/reports/admin/{report('buyer', email=SELLER)}?status="
    counts = []
    for status in ("resolved", "resolved", "pending", "dismissed", "resolved"):
        admin("PATCH", path + status)
        counts.append(users.find_one({"email": SELLER})["valid_reports_count"])
    assert counts == [1, 1, 0, 0, 1]
    admin("PATCH", path + "deleted", 422)


def test_every_action_is_recorded(admin, report, listing_id):
    admin("PATCH", f"/reports/admin/{report('a', listing_id)}?status=dismissed")
    admin("PUT", f"/admin/listing/hide/{listing_id}", json={"reason": "Banned item"})
    admin("PUT", f"/admin/listing/unhide/{listing_id}")
    admin("PUT", f"/admin/user/promote/{user_id('buyer')}")
    admin("PUT", f"/admin/user/flag/{user_id('buyer')}", json={"reason": "Spam"})
    admin("PUT", f"/admin/user/unflag/{user_id('buyer')}")
    admin("DELETE", f"/admin/listing/{listing_id}")
    log = admin("GET", "/admin/log")
    assert [entry["action"] for entry in reversed(log)] == [
        "report_dismissed", "listing_hidden", "listing_unhidden", "user_promoted",
        "user_suspended", "user_restored", "listing_deleted",
    ]
    assert {entry["admin_email"] for entry in log} == {"boss@example.com"}
    assert log[-2]["note"] == "Banned item"


def test_blank_reason_is_refused(report, listing_id):
    report("a", listing_id, expected=422, reason="   ")
