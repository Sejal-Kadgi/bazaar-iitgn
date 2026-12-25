import logging
from datetime import datetime

import cloudinary.uploader
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from auth import current_user, is_admin_user, optional_user, parse_id, require_self
from database import listings, notifications, watchlist
from models.listing import ListingSchema, ListingUpdateSchema

router = APIRouter(prefix="/listings", tags=["Listings"])
logger = logging.getLogger(__name__)

MAX_IMAGE_BYTES = 5 * 1024 * 1024


def is_supported_image(data: bytes) -> bool:
    """Check the file's real contents, not its name."""
    return (
        data.startswith(b"\xff\xd8\xff")
        or data.startswith(b"\x89PNG\r\n\x1a\n")
        or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")
    )


def serialize(item: dict, user: dict | None) -> dict:
    """Hide the seller's identity from visitors and contact details from others."""
    item["id"] = str(item.pop("_id"))
    item["tags"] = item.get("tags", [])
    if not user or user["email"] != item.get("owner_email"):
        item.pop("contact", None)
    if not user:
        item.pop("owner_email", None)
    return item


def find_own_listing(id: str, user: dict) -> dict:
    listing = listings.find_one({"_id": parse_id(id, "listing id")})
    if not listing:
        raise HTTPException(404, "Listing not found")
    if listing.get("owner_email") != user["email"]:
        raise HTTPException(403, "Only the seller can change this listing")
    return listing


@router.post("/upload-image")
def upload_image(file: UploadFile = File(...), user: dict = Depends(current_user)):
    data = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, "Images must be 5 MB or smaller")
    if not is_supported_image(data):
        raise HTTPException(400, "Please upload a JPG, PNG or WebP image")

    try:
        result = cloudinary.uploader.upload(data, resource_type="image")
    except Exception:
        logger.exception("Image upload failed")
        raise HTTPException(502, "Image upload failed. Please try again.")
    return {"message": "Image uploaded successfully", "image_url": result["secure_url"]}


@router.post("/")
def create_listing(data: ListingSchema, user: dict = Depends(current_user)):
    result = listings.insert_one(
        {
            **data.model_dump(),
            "owner_email": user["email"],
            "is_flagged": False,
            "is_hidden": False,
            "report_count": 0,
            "status": "available",
            "created_at": datetime.utcnow(),
        }
    )
    return {"message": "Listing created", "id": str(result.inserted_id)}


@router.get("/")
def get_listings(user: dict | None = Depends(optional_user)):
    # Hide listings that are auto-hidden by moderation
    return [serialize(item, user) for item in listings.find({"is_hidden": {"$ne": True}})]


@router.get("/my/{email}")
def get_my_listings(email: str, user: dict = Depends(current_user)):
    query = {"owner_email": require_self(email, user), "is_hidden": {"$ne": True}}
    return [serialize(item, user) for item in listings.find(query)]


@router.get("/{id}")
def get_listing_by_id(id: str, user: dict | None = Depends(optional_user)):
    item = listings.find_one({"_id": parse_id(id, "listing id")})
    may_see_hidden = user and item and (
        user["email"] == item.get("owner_email") or is_admin_user(user)
    )
    if not item or (item.get("is_hidden") and not may_see_hidden):
        raise HTTPException(404, "Listing not found")
    return serialize(item, user)


@router.put("/{id}")
def update_listing(
    id: str, data: ListingUpdateSchema, user: dict = Depends(current_user)
):
    existing = find_own_listing(id, user)

    # Only update fields that were actually sent
    changes = data.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(400, "No fields provided to update")

    listings.update_one({"_id": existing["_id"]}, {"$set": changes})

    old_price = existing.get("price", 0)
    new_price = changes.get("price", old_price)
    if new_price < old_price:
        title = existing.get("title", "an item")
        for watcher in watchlist.find({"listing_id": id}):
            notifications.insert_one(
                {
                    "user_email": watcher["user_email"],
                    "message": f'Price dropped for "{title}" from ₹{old_price} to ₹{new_price}',
                    "listing_id": id,
                    "type": "price_drop",
                    "read": False,
                    "created_at": datetime.utcnow(),
                }
            )
    return {"message": "Listing updated successfully"}


@router.delete("/{id}")
def delete_listing(id: str, user: dict = Depends(current_user)):
    existing = find_own_listing(id, user)
    if existing.get("status") == "reserved":
        raise HTTPException(400, "This item is reserved for a buyer and cannot be deleted")
    listings.delete_one({"_id": existing["_id"]})
    return {"message": "Listing deleted successfully"}
