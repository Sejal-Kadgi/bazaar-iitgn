from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from auth import current_admin, is_admin_user, parse_id, role_of
from config import ADMIN_EMAILS
from database import listings, moderation_log, reports, users
from moderation import close_listing_reports, hide, record, update_report_count
from notify import notify
from routes.offers import end_offers_for_removed_listing
from routes.reports import set_report_status

router = APIRouter(prefix="/admin", tags=["Admin"])

PRIVATE_USER_FIELDS = {"password": 0, "session_version": 0}


class ReasonSchema(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    reason: str = Field("", max_length=300)


def with_id(item: dict) -> dict:
    item["id"] = str(item.pop("_id"))
    return item


def find_user(user_id: str) -> dict:
    user = users.find_one({"_id": parse_id(user_id, "user ID")})
    if not user:
        raise HTTPException(404, "User not found")
    return user


def find_listing(listing_id: str) -> dict:
    listing = listings.find_one({"_id": parse_id(listing_id, "listing ID")})
    if not listing:
        raise HTTPException(404, "Listing not found")
    return listing


@router.get("/listings")
def get_all(admin: dict = Depends(current_admin)):
    return [with_id(item) for item in listings.find()]


@router.put("/listing/hide/{id}")
def hide_listing(
    id: str, data: ReasonSchema | None = None, admin: dict = Depends(current_admin)
):
    listing = find_listing(id)
    reason = (data and data.reason) or "it does not follow the marketplace rules"
    if hide(listing, reason):
        record(admin, "listing_hidden", listing.get("title", ""), id, reason)
    return {"message": "Listing hidden"}


@router.put("/listing/unhide/{id}")
def unhide_listing(id: str, admin: dict = Depends(current_admin)):
    """Show an item again. Its open reports are dismissed, or it would be hidden again."""
    listing = find_listing(id)
    result = listings.update_one(
        {"_id": listing["_id"], "is_hidden": True}, {"$set": {"is_hidden": False}}
    )
    close_listing_reports(id, "dismissed")
    update_report_count(listing)
    if result.matched_count:
        title = listing.get("title", "Your item")
        notify(listing["owner_email"], f"'{title}' is visible again", id, "listing_visible")
        record(admin, "listing_unhidden", title, id)
    return {"message": "Listing is visible again"}


@router.delete("/listing/{id}")
def delete_listing(id: str, reason: str = "", admin: dict = Depends(current_admin)):
    listing = find_listing(id)
    listings.delete_one({"_id": listing["_id"]})

    title, reason = listing.get("title", "Your item"), reason.strip()[:300]
    end_offers_for_removed_listing(id, title)
    close_listing_reports(id, "resolved")
    notify(
        listing["owner_email"],
        f"'{title}' was removed by an admin." + (f" Reason: {reason}" if reason else ""),
        id, "listing_removed",
    )
    record(admin, "listing_deleted", title, id, reason)
    return {"message": "Deleted"}


@router.get("/reports")
def get_reports(admin: dict = Depends(current_admin)):
    return [with_id(item) for item in reports.find()]


@router.get("/users")
def get_users(admin: dict = Depends(current_admin)):
    data = []
    for user in users.find({}, PRIVATE_USER_FIELDS):
        user["role"] = role_of(user)
        data.append(with_id(user))
    return data


@router.get("/log")
def get_log(admin: dict = Depends(current_admin)):
    """The latest 100 moderation actions."""
    return [with_id(i) for i in moderation_log.find().sort("created_at", -1).limit(100)]


@router.put("/report/resolve/{report_id}")
def resolve_report(report_id: str, admin: dict = Depends(current_admin)):
    set_report_status(report_id, "resolved", admin)
    return {"message": "Report marked resolved"}


@router.put("/user/promote/{user_id}")
def promote_user(user_id: str, admin: dict = Depends(current_admin)):
    user = find_user(user_id)
    if not user.get("email_verified"):
        raise HTTPException(400, "This person must sign in with Google first")
    users.update_one(
        {"_id": user["_id"]},
        {"$set": {"role": "admin", "admin_granted_by": admin["email"]}},
    )
    record(admin, "user_promoted", user["email"], user_id)
    return {"message": "User promoted to admin"}


@router.put("/user/flag/{user_id}")
def flag_user(
    user_id: str, data: ReasonSchema | None = None, admin: dict = Depends(current_admin)
):
    user = find_user(user_id)
    if user["email"] == admin["email"]:
        raise HTTPException(400, "You cannot suspend yourself")
    if user["email"] in ADMIN_EMAILS or (
        is_admin_user(user) and admin["email"] not in ADMIN_EMAILS
    ):
        raise HTTPException(403, "You cannot suspend this admin")
    users.update_one(
        {"_id": user["_id"]}, {"$set": {"banned": True, "banned_at": datetime.utcnow()}}
    )
    # Their items come back unchanged if the account is restored
    listings.update_many({"owner_email": user["email"]}, {"$set": {"owner_suspended": True}})
    record(admin, "user_suspended", user["email"], user_id, data.reason if data else "")
    return {"message": "User suspended"}


@router.put("/user/unflag/{user_id}")
def unflag_user(user_id: str, admin: dict = Depends(current_admin)):
    user = find_user(user_id)
    users.update_one({"_id": user["_id"]}, {"$set": {"banned": False}})
    listings.update_many({"owner_email": user["email"]}, {"$unset": {"owner_suspended": ""}})
    record(admin, "user_restored", user["email"], user_id)
    return {"message": "User restored"}
