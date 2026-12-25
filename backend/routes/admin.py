from fastapi import APIRouter, Depends, HTTPException

from auth import current_admin, is_admin_user, parse_id, role_of
from config import ADMIN_EMAILS
from database import listings, reports, users

router = APIRouter(prefix="/admin", tags=["Admin"])

PRIVATE_USER_FIELDS = {"password": 0, "session_version": 0}


def with_id(item: dict) -> dict:
    item["id"] = str(item.pop("_id"))
    return item


def find_user(user_id: str) -> dict:
    user = users.find_one({"_id": parse_id(user_id, "user ID")})
    if not user:
        raise HTTPException(404, "User not found")
    return user


@router.get("/listings")
def get_all(admin: dict = Depends(current_admin)):
    return [with_id(item) for item in listings.find()]


@router.delete("/listing/{id}")
def delete_listing(id: str, admin: dict = Depends(current_admin)):
    result = listings.delete_one({"_id": parse_id(id, "listing ID")})
    if result.deleted_count == 0:
        raise HTTPException(404, "Listing not found")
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


@router.put("/report/resolve/{report_id}")
def resolve_report(report_id: str, admin: dict = Depends(current_admin)):
    result = reports.update_one(
        {"_id": parse_id(report_id, "report ID")}, {"$set": {"status": "resolved"}}
    )
    if result.matched_count == 0:
        raise HTTPException(404, "Report not found")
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
    return {"message": "User promoted to admin"}


@router.put("/user/flag/{user_id}")
def flag_user(user_id: str, admin: dict = Depends(current_admin)):
    user = find_user(user_id)
    if user["email"] == admin["email"]:
        raise HTTPException(400, "You cannot suspend yourself")
    if user["email"] in ADMIN_EMAILS or (
        is_admin_user(user) and admin["email"] not in ADMIN_EMAILS
    ):
        raise HTTPException(403, "You cannot suspend this admin")
    users.update_one({"_id": user["_id"]}, {"$set": {"banned": True}})
    return {"message": "User suspended"}


@router.put("/user/unflag/{user_id}")
def unflag_user(user_id: str, admin: dict = Depends(current_admin)):
    user = find_user(user_id)
    users.update_one({"_id": user["_id"]}, {"$set": {"banned": False}})
    return {"message": "User restored"}
