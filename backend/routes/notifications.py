from fastapi import APIRouter, Depends, HTTPException

from auth import current_user, parse_id, require_self
from database import notifications

router = APIRouter(prefix="/notifications", tags=["Notifications"])


@router.get("/{user_email}")
def get_notifications(user_email: str, user: dict = Depends(current_user)):
    user_email = require_self(user_email, user)
    data = list(
        notifications.find({"user_email": user_email}).sort("created_at", -1).limit(50)
    )

    for item in data:
        item["id"] = str(item["_id"])
        del item["_id"]

    return data


@router.put("/read/{notification_id}")
def mark_notification_read(notification_id: str, user: dict = Depends(current_user)):
    obj_id = parse_id(notification_id, "notification id")

    result = notifications.update_one(
        {"_id": obj_id, "user_email": user["email"]},
        {"$set": {"read": True}}
    )

    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")

    return {"message": "Notification marked as read"}


@router.put("/read-all/{user_email}")
def mark_all_notifications_read(user_email: str, user: dict = Depends(current_user)):
    user_email = require_self(user_email, user)
    notifications.update_many(
        {"user_email": user_email, "read": False},
        {"$set": {"read": True}}
    )

    return {"message": "All notifications marked as read"}

