from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from auth import current_user, require_self, role_of
from routes.auth import has_usable_password
from database import users, listings, offers, watchlist, notifications
from trust import account_age_days, is_verified, trust_label, trust_score

router = APIRouter(prefix="/user", tags=["User"])
count_pool = ThreadPoolExecutor(max_workers=10)


# =========================
# NEW: Edit Profile Schema
# =========================
class UpdateProfileSchema(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(max_length=100)
    phone: str = Field(max_length=20)
    hostel: str = Field(max_length=100)


@router.get("/profile/{email}")
def profile(email: str, viewer: dict = Depends(current_user)):
    email = email.strip().lower()
    is_self = viewer["email"] == email
    user = viewer if is_self else users.find_one({"email": email})

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Count together instead of one by one, because each count waits on the network.
    counts = {
        "listings": (listings, {"owner_email": email}),
        "trades": (offers, {
            "$or": [{"buyer_email": email}, {"seller_email": email}],
            "status": "completed",
        }),
    }
    if is_self:
        counts["offers"] = (offers, {"buyer_email": email})
        counts["watchlist"] = (watchlist, {"user_email": email})
        counts["alerts"] = (notifications, {"user_email": email})

    pending = {
        name: count_pool.submit(collection.count_documents, query)
        for name, (collection, query) in counts.items()
    }
    stats = {name: result.result() for name, result in pending.items()}
    successful_trades = stats.pop("trades")

    karma_score = trust_score(user, successful_trades)
    verified = is_verified(user)

    public_profile = {
        "email": user["email"],
        "full_name": user.get("full_name", ""),
        "verified": verified,

        # New Karma object
        "karma": {
            "score": karma_score,
            "trust_label": trust_label(karma_score),
            "account_age_days": account_age_days(user),
            "successful_trades": successful_trades
        },

        # Keep old field also (optional, for compatibility)
        "karma_score": karma_score,

        "stats": stats,
    }
    if not is_self:
        return public_profile

    # Private details are only for the person themselves
    return {
        **public_profile,
        "role": role_of(user),
        "phone": user.get("phone", ""),
        "hostel": user.get("hostel", ""),
        "has_password": has_usable_password(user),
    }


# =========================
# NEW: Update Profile Route
# =========================
@router.put("/update-profile")
def update_profile(data: UpdateProfileSchema, user: dict = Depends(current_user)):
    users.update_one(
        {"email": user["email"]},
        {
            "$set": {
                "full_name": data.full_name,
                "phone": data.phone,
                "hostel": data.hostel
            }
        }
    )

    return {"message": "Profile updated successfully"}


@router.get("/my-listings/{email}")
def my_listings(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = list(listings.find({"owner_email": email}))
    for i in data:
        i["id"] = str(i["_id"])
        del i["_id"]
    return data


@router.get("/watchlist/{email}")
def get_watchlist(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    # Get watchlist entries for this user
    watchlist_entries = list(watchlist.find({"user_email": email}, {"_id": 0}))

    # Extract listing IDs (stored as strings of Mongo _id)
    listing_ids = [str(entry["listing_id"]) for entry in watchlist_entries if "listing_id" in entry]

    if not listing_ids:
        return []

    # Get all listings and match by Mongo _id converted to string
    all_listings = list(listings.find({}))

    matched_items = []
    for item in all_listings:
        item_id = str(item["_id"])
        if item_id in listing_ids:
            item["id"] = item_id
            del item["_id"]
            item.pop("contact", None)
            matched_items.append(item)

    return matched_items


@router.get("/notifications/{email}")
def get_notifications(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = list(notifications.find({"user_email": email}))
    for i in data:
        i["id"] = str(i["_id"])
        del i["_id"]
    return data