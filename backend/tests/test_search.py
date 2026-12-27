import pytest

from database import listings
from routes import listings as listing_routes

ITEMS = [
    ("Red Cycle", 3000, "Cycles", "Aibaan", "Gear cycle, good brakes", ["hero"]),
    ("MA 101 Calculus Notes", 150, "Books", "Beauki", "Neat notes", ["maths"]),
    ("Table Lamp", 400, "Hostel Gear", "Aibaan", "Warm light (new)", []),
    ("Scientific Calculator", 700, "Electronics", "Duven", "Casio", ["exam", "ma101"]),
]


@pytest.fixture
def search(api, people):
    for title, price, category, hostel, description, tags in ITEMS:
        body = {"title": title, "price": price, "category": category, "hostel": hostel,
                "description": description, "tags": tags, "contact": "99"}
        assert api.post("/listings/", json=body, headers=people["seller"]).status_code == 200

    def find(expected=200, **params):
        response = api.get("/listings/search", params=params)
        assert response.status_code == expected, response.text
        return [item["title"].split()[0] for item in response.json()["items"]] if expected == 200 else None

    return find


@pytest.mark.parametrize("text,titles", [
    ("", ["Scientific", "Table", "MA", "Red"]),
    ("CYCLE", ["Red"]),
    ("brakes red", ["Red"]),          # any order, any field
    ("red lamp", []),                 # every word must match
    ("ma101", ["Scientific", "MA"]),  # course codes with and without a space
    ("MA-101", ["Scientific", "MA"]),
    ("hero", ["Red"]),
    ("(new)", ["Table"]),             # symbols are plain text
    (".*", []),
])
def test_search_words(search, text, titles):
    assert search(q=text) == titles


def test_filters_combine(search):
    assert search(hostel="Aibaan") == ["Table", "Red"]
    assert search(hostel="Aibaan", category="Cycles") == ["Red"]
    assert search(min_price=400, max_price=700) == ["Scientific", "Table"]
    assert search(q="casio", max_price=100) == []


def test_sorting(search):
    assert search(sort="price_low") == ["MA", "Table", "Scientific", "Red"]
    assert search(sort="price_high") == ["Red", "Scientific", "Table", "MA"]
    assert search(sort="oldest") == ["Red", "MA", "Table", "Scientific"]


def test_bad_values_are_refused(search):
    search(422, sort="random")
    search(422, page=0)
    search(422, min_price="cheap")
    search(422, q="x" * 101)


def test_pages_cover_every_item_once(api, people, monkeypatch):
    listings.insert_many(
        {"title": f"Item {n}", "price": 10, "owner_email": "seller@iitgn.ac.in"} for n in range(50)
    )
    seen, page, more = [], 1, True
    while more:
        data = api.get("/listings/search", params={"page": page, "sort": "price_low"}).json()
        assert data["total"] == 50
        seen += [item["id"] for item in data["items"]]
        page, more = page + 1, data["has_more"]
    assert (page - 1, len(seen), len(set(seen))) == (3, 50, 50)


def test_search_hides_the_same_things_as_the_home_page(api, people, search):
    listings.update_one({"title": "Red Cycle"}, {"$set": {"is_hidden": True}})
    listings.update_one({"title": "Table Lamp"}, {"$set": {"status": "sold"}})
    listings.update_one({"price": 150}, {"$set": {"owner_suspended": True}})
    assert search() == ["Scientific"]
    visitor = api.get("/listings/search").json()["items"][0]
    assert "contact" not in visitor and "owner_email" not in visitor


# ----- Photos -----
CLOUD = "https://res.cloudinary.com/demo/image/upload/v1/"


@pytest.mark.parametrize("images,status", [
    ([CLOUD + f"{n}.jpg" for n in range(5)], 200),
    ([CLOUD + f"{n}.jpg" for n in range(6)], 422),
    (["https://tracker.example/pixel.png"], 422),
    (["javascript:alert(1)"], 422),
])
def test_only_our_uploads_can_be_photos(api, people, listing_id, images, status):
    url = f"/listings/{listing_id}"
    assert api.put(url, json={"images": images}, headers=people["seller"]).status_code == status
    assert api.get(url).json()["images"] == (images if status == 200 else [])


def test_all_photos_can_be_removed(api, people, listing_id):
    url = f"/listings/{listing_id}"
    for images in ([CLOUD + "a.jpg"], []):
        api.put(url, json={"images": images}, headers=people["seller"])
        assert api.get(url).json()["images"] == images


def test_stored_photos_are_limited_in_size(api, people, monkeypatch):
    options = {}
    monkeypatch.setattr(listing_routes.cloudinary.uploader, "upload",
                        lambda data, **k: options.update(k) or {"secure_url": CLOUD + "a.jpg"})
    api.post("/listings/upload-image", headers=people["seller"],
             files={"file": ("a.jpg", b"\xff\xd8\xff000", "image/jpeg")})
    assert options["transformation"]["crop"] == "limit"
