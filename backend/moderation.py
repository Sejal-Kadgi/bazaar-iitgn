"""Shared rules for hiding items, closing reports and recording what admins do."""
from datetime import datetime

from database import listings, moderation_log, reports
from notify import notify

REPORTS_TO_HIDE = 3
OPEN_REPORTS = ["pending", "reviewed"]

# Items other people may see
VISIBLE = {"is_hidden": {"$ne": True}, "owner_suspended": {"$ne": True}}


def is_out_of_view(listing: dict) -> bool:
    return bool(listing.get("is_hidden") or listing.get("owner_suspended"))


def record(admin: dict, action: str, target: str, target_id: str, note: str = ""):
    """Keep a history of who did what, so decisions can be checked later."""
    moderation_log.insert_one(
        {
            "admin_email": admin["email"],
            "action": action,
            "target": target,
            "target_id": target_id,
            "note": note,
            "created_at": datetime.utcnow(),
        }
    )


def update_report_count(listing: dict) -> int:
    """Count the open reports on an item, so closed ones stop counting against it."""
    count = reports.count_documents(
        {
            "target_type": "listing",
            "target_id": str(listing["_id"]),
            "status": {"$in": OPEN_REPORTS},
        }
    )
    listings.update_one(
        {"_id": listing["_id"]}, {"$set": {"report_count": count, "is_flagged": count > 0}}
    )
    return count


def hide(listing: dict, reason: str) -> bool:
    """Hide an item and tell its seller. Returns False if it was already hidden."""
    result = listings.update_one(
        {"_id": listing["_id"], "is_hidden": {"$ne": True}}, {"$set": {"is_hidden": True}}
    )
    if result.matched_count == 0:
        return False
    notify(
        listing["owner_email"],
        f"'{listing.get('title', 'Your item')}' was hidden. Reason: {reason}",
        str(listing["_id"]),
        "listing_hidden",
    )
    return True


def close_listing_reports(listing_id: str, status: str):
    reports.update_many(
        {"target_type": "listing", "target_id": listing_id, "status": {"$in": OPEN_REPORTS}},
        {"$set": {"status": status, "closed_at": datetime.utcnow()}},
    )
