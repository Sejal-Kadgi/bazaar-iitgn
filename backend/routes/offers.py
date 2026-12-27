from datetime import datetime

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from auth import current_user, parse_id, require_self
from database import listings, offers, transactions, users
from limits import limited_user
from moderation import VISIBLE, is_out_of_view
from notify import notify

router = APIRouter(prefix="/offers", tags=["Offers"])

# pending / countered -> accepted -> completed
#                     -> rejected, withdrawn     -> cancelled
OPEN = ["pending", "countered"]
ACTIVE = [*OPEN, "accepted"]


# -----------------------------
# Schemas
# -----------------------------
class CreateOfferSchema(BaseModel):
    listing_id: str
    offer_price: int = Field(gt=0, le=1_000_000)


class CounterOfferSchema(BaseModel):
    offer_id: str
    counter_price: int = Field(gt=0, le=1_000_000)


class OfferActionSchema(BaseModel):
    offer_id: str


class CancelDealSchema(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    offer_id: str
    reason: str = Field("", max_length=300)


# -----------------------------
# Helpers
# -----------------------------
def last_actor(offer: dict) -> str | None:
    history = offer.get("history") or []
    return history[-1].get("by") if history else None


def other_party(offer: dict, email: str) -> str:
    return offer["seller_email"] if email == offer["buyer_email"] else offer["buyer_email"]


def listing_object_id(offer: dict) -> ObjectId | None:
    try:
        return ObjectId(offer["listing_id"])
    except (InvalidId, TypeError):
        return None


def first_image(listing: dict) -> str:
    return (listing.get("images") or [""])[0]


def with_listing(items: list[dict], viewer_email: str) -> list[dict]:
    """Add what the screens need about each offer's listing."""
    ids = [i for i in map(listing_object_id, items) if i]
    found = {
        str(item["_id"]): item
        for item in listings.find(
            {"_id": {"$in": ids}}, {"title": 1, "status": 1, "contact": 1, "images": {"$slice": 1}}
        )
    } if ids else {}

    for offer in items:
        listing = found.get(offer["listing_id"], {})
        offer["id"] = str(offer.pop("_id"))
        offer["listing_title"] = listing.get("title") or offer.get("listing_title") or "Removed item"
        offer["listing_exists"] = bool(listing)
        offer["listing_image"] = first_image(listing)
        offer["last_by"] = last_actor(offer)
        # The seller's contact note is shared only once a deal is agreed
        if offer["status"] == "accepted" and viewer_email == offer["buyer_email"]:
            offer["seller_contact"] = listing.get("contact", "")
    return items


def find_own_offer(offer_id: str, user: dict) -> dict:
    offer = offers.find_one({"_id": parse_id(offer_id, "offer ID")})
    if not offer:
        raise HTTPException(status_code=404, detail="Offer not found")
    if user["email"] not in (offer["buyer_email"], offer["seller_email"]):
        raise HTTPException(status_code=403, detail="Not authorized for this offer")
    return offer


def change_offer(offer: dict, by: str, action: str, status: str, **fields) -> dict | None:
    """Update an offer only if nobody changed it since it was read."""
    now = datetime.utcnow()
    price = fields.get("current_price", offer["current_price"])
    return offers.find_one_and_update(
        {
            "_id": offer["_id"],
            "status": offer["status"],
            "updated_at": offer.get("updated_at"),
        },
        {
            "$set": {"status": status, "updated_at": now, **fields},
            "$push": {
                "history": {
                    "by": by, "action": action, "price": price,
                    "timestamp": now.isoformat(),
                }
            },
        },
        return_document=ReturnDocument.AFTER,
    )


def changed_meanwhile():
    return HTTPException(
        status_code=409, detail="This offer was just updated. Refresh and try again."
    )


def close_open_offers(listing_id: str, message: str, except_id: ObjectId | None = None):
    """Reject the remaining offers on an item and tell each buyer."""
    for offer in list(offers.find({"listing_id": listing_id, "status": {"$in": OPEN}})):
        if offer["_id"] == except_id:
            continue
        if change_offer(offer, offer["seller_email"], "closed", "rejected"):
            notify(offer["buyer_email"], message, listing_id, "offer_closed")


def end_offers_for_removed_listing(listing_id: str, title: str):
    """An admin removed the item, so end every open offer and agreed deal on it."""
    close_open_offers(listing_id, f"'{title}' was removed by an admin")
    for offer in list(offers.find({"listing_id": listing_id, "status": "accepted"})):
        if change_offer(offer, "admin", "cancelled", "cancelled", cancel_reason="Item removed by an admin"):
            for person in (offer["buyer_email"], offer["seller_email"]):
                notify(
                    person, f"The deal for '{title}' was cancelled because an admin removed the item",
                    listing_id, "deal_cancelled",
                )


def respond(message: str, offer: dict, user: dict) -> dict:
    return {"message": message, "offer": with_listing([offer], user["email"])[0]}


# -----------------------------
# Create Offer
# Buyer makes first offer
# -----------------------------
@router.post("/create")
def create_offer(
    payload: CreateOfferSchema, user: dict = Depends(limited_user("offers"))
):
    listing = listings.find_one({"_id": parse_id(payload.listing_id, "listing ID")})
    if not listing or is_out_of_view(listing):
        raise HTTPException(status_code=404, detail="Listing not found")

    # Prevent offers on reserved/sold items
    if listing.get("status") in ["reserved", "sold"]:
        raise HTTPException(
            status_code=400,
            detail=f"This item is already {listing.get('status')} and not available for offers",
        )

    buyer_email, seller_email = user["email"], listing["owner_email"]
    if buyer_email == seller_email:
        raise HTTPException(status_code=400, detail="You cannot make an offer on your own listing")

    now = datetime.utcnow()
    title = listing.get("title", "your listing")

    existing = offers.find_one(
        {"listing_id": payload.listing_id, "buyer_email": buyer_email, "status": {"$in": ACTIVE}}
    )
    if existing:
        raise HTTPException(status_code=400, detail="Active offer already exists for this listing")

    try:
        # A unique index also refuses a second active offer from a double click
        result = offers.insert_one(
            {
                "listing_id": payload.listing_id,
                "buyer_email": buyer_email,
                "listing_title": title,
                "seller_email": seller_email,
                "original_price": listing.get("price", 0),
                "current_price": payload.offer_price,
                "status": "pending",
                "accepted_by": None,
                "created_at": now,
                "updated_at": now,
                "history": [
                    {
                        "by": buyer_email, "action": "proposed",
                        "price": payload.offer_price, "timestamp": now.isoformat(),
                    }
                ],
            }
        )
    except DuplicateKeyError:
        raise HTTPException(status_code=400, detail="Active offer already exists for this listing")

    notify(
        seller_email, f"New offer of ₹{payload.offer_price} for '{title}'",
        payload.listing_id, "offer_new",
    )
    offer = offers.find_one({"_id": result.inserted_id})
    return respond("Offer created successfully", offer, user)


# -----------------------------
# Counter Offer
# Buyer or Seller can counter
# -----------------------------
@router.post("/counter")
def counter_offer(payload: CounterOfferSchema, user: dict = Depends(current_user)):
    offer = find_own_offer(payload.offer_id, user)
    if offer["status"] not in OPEN:
        raise HTTPException(status_code=400, detail="Offer can no longer be countered")
    if last_actor(offer) == user["email"]:
        raise HTTPException(status_code=400, detail="Wait for the other party to respond")

    updated = change_offer(
        offer, user["email"], "countered", "countered", current_price=payload.counter_price
    )
    if not updated:
        raise changed_meanwhile()

    response = respond("Counter-offer sent successfully", updated, user)
    notify(
        other_party(offer, user["email"]),
        f"Counter-offer of ₹{payload.counter_price} for '{updated['listing_title']}'",
        offer["listing_id"], "offer_countered",
    )
    return response


# -----------------------------
# Accept Offer / Accept Counter
# -----------------------------
@router.post("/accept")
def accept_offer(payload: OfferActionSchema, user: dict = Depends(current_user)):
    offer = find_own_offer(payload.offer_id, user)
    if offer["status"] not in OPEN:
        raise HTTPException(status_code=400, detail="Offer cannot be accepted")
    if last_actor(offer) == user["email"]:
        raise HTTPException(status_code=400, detail="You cannot accept your own latest offer")

    # Claim the item first. Only one request can succeed, so it is never sold twice.
    listing_id = listing_object_id(offer)
    claimed = listings.find_one_and_update(
        {"_id": listing_id, "status": {"$nin": ["reserved", "sold"]}, **VISIBLE},
        {"$set": {"status": "reserved", "reserved_offer_id": str(offer["_id"])}},
    )
    if not claimed:
        raise HTTPException(status_code=409, detail="This item is no longer available")

    updated = change_offer(
        offer, user["email"], "accepted", "accepted", accepted_by=user["email"]
    )
    if not updated:
        release_listing(offer)
        raise changed_meanwhile()

    title = claimed.get("title", "an item")
    notify(
        other_party(offer, user["email"]),
        f"Your offer of ₹{offer['current_price']} for '{title}' was accepted",
        offer["listing_id"], "offer_accepted",
    )
    close_open_offers(
        offer["listing_id"], f"'{title}' was reserved for another buyer", offer["_id"]
    )
    return respond("Offer accepted successfully", updated, user)


def release_listing(offer: dict):
    """Make an item available again, but only if this offer reserved it."""
    listings.update_one(
        {
            "_id": listing_object_id(offer),
            "status": "reserved",
            # Reservations made by older versions do not name their offer
            "reserved_offer_id": {"$in": [str(offer["_id"]), None]},
        },
        {"$set": {"status": "available"}, "$unset": {"reserved_offer_id": ""}},
    )


# -----------------------------
# Reject Offer / Reject Counter / Withdraw your own offer
# -----------------------------
@router.post("/reject")
def reject_offer(payload: OfferActionSchema, user: dict = Depends(current_user)):
    offer = find_own_offer(payload.offer_id, user)
    if offer["status"] not in OPEN:
        raise HTTPException(status_code=400, detail="Offer cannot be rejected")

    withdrawn = last_actor(offer) == user["email"]
    status = "withdrawn" if withdrawn else "rejected"
    updated = change_offer(offer, user["email"], status, status)
    if not updated:
        raise changed_meanwhile()

    response = respond(f"Offer {status} successfully", updated, user)
    notify(
        other_party(offer, user["email"]),
        f"The offer for '{updated['listing_title']}' was {status}",
        offer["listing_id"], f"offer_{status}",
    )
    return response


# -----------------------------
# Cancel an accepted deal, for example when someone does not show up
# -----------------------------
@router.post("/cancel")
def cancel_deal(payload: CancelDealSchema, user: dict = Depends(current_user)):
    offer = find_own_offer(payload.offer_id, user)
    if offer["status"] != "accepted":
        raise HTTPException(status_code=400, detail="Only accepted deals can be cancelled")

    updated = change_offer(
        offer, user["email"], "cancelled", "cancelled",
        cancelled_by=user["email"], cancel_reason=payload.reason,
    )
    if not updated:
        raise changed_meanwhile()
    release_listing(offer)

    response = respond("Deal cancelled. The item is available again.", updated, user)
    reason = f" Reason: {payload.reason}" if payload.reason else ""
    notify(
        other_party(offer, user["email"]),
        f"The deal for '{updated['listing_title']}' was cancelled.{reason}",
        offer["listing_id"], "deal_cancelled",
    )
    return response


# -----------------------------
# Complete Trade
# Marks the offer completed and the listing sold, creates the transaction
# needed for reviews, and counts the trade once for each person
# -----------------------------
@router.post("/complete")
def complete_offer(payload: OfferActionSchema, user: dict = Depends(current_user)):
    offer = find_own_offer(payload.offer_id, user)
    if offer["status"] != "accepted":
        raise HTTPException(status_code=400, detail="Only accepted offers can be completed")

    updated = change_offer(offer, user["email"], "completed", "completed")
    if not updated:
        raise changed_meanwhile()

    listings.update_one({"_id": listing_object_id(offer)}, {"$set": {"status": "sold"}})
    transactions.update_one(
        {"offer_id": str(offer["_id"])},
        {
            "$setOnInsert": {
                "listing_id": offer["listing_id"],
                "buyer_email": offer["buyer_email"],
                "seller_email": offer["seller_email"],
                "final_price": offer.get("current_price", 0),
                "status": "completed",
                "buyer_reviewed": False,
                "seller_reviewed": False,
                "completed_at": datetime.utcnow(),
            }
        },
        upsert=True,
    )
    users.update_many(
        {"email": {"$in": [offer["buyer_email"], offer["seller_email"]]}},
        {"$inc": {"completed_trades": 1}},
    )

    response = respond("Trade completed successfully", updated, user)
    notify(
        other_party(offer, user["email"]),
        f"The trade for '{updated['listing_title']}' was completed at ₹{offer['current_price']}",
        offer["listing_id"], "deal_completed",
    )
    return response


# -----------------------------
# Offers made, offers received, and both
# -----------------------------
def list_offers(query: dict, email: str) -> list[dict]:
    return with_listing(list(offers.find(query).sort("updated_at", -1)), email)


@router.get("/buyer/{email}")
def get_my_offers(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    return list_offers({"buyer_email": email}, email)


@router.get("/seller/{email}")
def get_seller_offers(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    return list_offers({"seller_email": email}, email)


@router.get("/user/{email}")
def get_user_offers(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    return list_offers({"$or": [{"buyer_email": email}, {"seller_email": email}]}, email)
