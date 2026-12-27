from datetime import datetime
from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from auth import current_admin, parse_id
from database import listings, reports, users
from limits import limited_user
from moderation import OPEN_REPORTS, REPORTS_TO_HIDE, hide, record, update_report_count

router = APIRouter(prefix="/reports", tags=["Reports"])

ReportStatus = Literal["pending", "reviewed", "resolved", "dismissed"]


class ReportCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    target_type: str   # "listing" or "user"
    target_id: str = ""   # listing id if target_type == listing
    target_user_email: str = ""
    reason: str = Field(min_length=1, max_length=200)
    description: str = Field("", max_length=2000)


@router.post("/")
def create_report(data: ReportCreate, user: dict = Depends(limited_user("reports"))):
    reporter = user["email"]
    target_user_email = data.target_user_email.lower()

    if data.target_type not in ["listing", "user"]:
        raise HTTPException(status_code=400, detail="target_type must be 'listing' or 'user'")

    if data.target_type == "listing":
        target = listings.find_one({"_id": parse_id(data.target_id, "listing ID")})
        target_owner = target.get("owner_email") if target else None
    else:
        target = users.find_one({"email": target_user_email})
        target_owner = target_user_email
    if not target:
        raise HTTPException(status_code=404, detail="Report target not found")
    if target_owner == reporter:
        raise HTTPException(status_code=400, detail="You cannot report yourself")

    # Prevent duplicate reports by same user on same target
    same_target = {
        "reporter_email": reporter,
        "target_type": data.target_type,
        "target_id": data.target_id,
        "target_user_email": target_user_email,
    }
    if reports.find_one(same_target):
        raise HTTPException(status_code=400, detail="You already reported this target")

    result = reports.insert_one(
        {
            **same_target,
            # Kept so the report still makes sense if the item is deleted
            "target_title": target.get("title", "") if data.target_type == "listing" else "",
            "target_owner": target_owner,
            "reason": data.reason,
            "description": data.description,
            "status": "pending",
            "created_at": datetime.utcnow(),
        }
    )

    if data.target_type == "listing" and update_report_count(target) >= REPORTS_TO_HIDE:
        hide(target, "several people reported it. An admin will check it.")

    return {
        "message": "Report submitted successfully",
        "report_id": str(result.inserted_id),
    }


@router.get("/admin/all")
def get_all_reports(admin: dict = Depends(current_admin)):
    all_reports = list(reports.find().sort("created_at", -1))
    ids = [
        ObjectId(r["target_id"])
        for r in all_reports
        if r["target_type"] == "listing" and ObjectId.is_valid(r.get("target_id", ""))
    ]
    fields = {"title": 1, "price": 1, "owner_email": 1, "is_hidden": 1}
    found = {str(i["_id"]): i for i in listings.find({"_id": {"$in": ids}}, fields)}

    for report in all_reports:
        report["_id"] = str(report["_id"])
        item = found.get(report.get("target_id"))
        if report["target_type"] == "listing":
            report["listing_exists"] = item is not None
            if item:
                report["target_title"] = item.get("title", "")
                report["target_owner"] = item.get("owner_email", "")
                report["listing_price"] = item.get("price")
                report["listing_hidden"] = bool(item.get("is_hidden"))
        else:
            report["target_owner"] = report["target_user_email"]
    return {"reports": all_reports}


def set_report_status(report_id: str, status: str, admin: dict):
    obj_id = parse_id(report_id, "report ID")
    changes = {"status": status}
    if status not in OPEN_REPORTS:
        changes["closed_at"] = datetime.utcnow()

    # Returns the report as it was before, so each change is counted only once
    before = reports.find_one_and_update({"_id": obj_id}, {"$set": changes})
    if not before:
        raise HTTPException(status_code=404, detail="Report not found")
    if before.get("status") == status:
        return

    if before["target_type"] == "user":
        # Confirmed reports lower a person's trust score. Reopening one undoes that.
        change = (status == "resolved") - (before.get("status") == "resolved")
        if change:
            users.update_one(
                {"email": before["target_user_email"]},
                {"$inc": {"valid_reports_count": change}},
            )
        target = before["target_user_email"]
    else:
        listing = listings.find_one({"_id": parse_id(before["target_id"], "listing ID")})
        if listing:
            update_report_count(listing)
        target = (listing or before).get("title") or before.get("target_title") or "Removed item"
    record(admin, f"report_{status}", target, report_id, before.get("reason", ""))


@router.patch("/admin/{report_id}")
def update_report_status(
    report_id: str, status: ReportStatus, admin: dict = Depends(current_admin)
):
    set_report_status(report_id, status, admin)
    return {"message": f"Report marked as {status}"}
