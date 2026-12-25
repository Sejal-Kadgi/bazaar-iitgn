from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from auth import current_admin, current_user, parse_id
from database import reports, listings, users
from datetime import datetime

router = APIRouter(prefix="/reports", tags=["Reports"])


class ReportCreate(BaseModel):
    target_type: str   # "listing" or "user"
    target_id: str = ""   # listing id if target_type == listing
    target_user_email: str = ""
    reason: str = Field(min_length=1, max_length=200)
    description: str = Field("", max_length=2000)


@router.post("/")
def create_report(data: ReportCreate, user: dict = Depends(current_user)):
    reporter = user["email"]
    target_user_email = data.target_user_email.strip().lower() if data.target_user_email else ""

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
    existing = reports.find_one({
        "reporter_email": reporter,
        "target_type": data.target_type,
        "target_id": data.target_id,
        "target_user_email": target_user_email
    })

    if existing:
        raise HTTPException(status_code=400, detail="You already reported this target")

    report_doc = {
        "reporter_email": reporter,
        "target_type": data.target_type,
        "target_id": data.target_id,
        "target_user_email": target_user_email,
        "reason": data.reason,
        "description": data.description.strip(),
        "status": "pending",
        "created_at": datetime.utcnow()
    }

    result = reports.insert_one(report_doc)

    # If listing report, increment report count
    if data.target_type == "listing":
        new_count = target.get("report_count", 0) + 1
        changes = {"report_count": new_count, "is_flagged": True}
        if new_count >= 3:  # auto-hide after 3 reports
            changes["is_hidden"] = True
        listings.update_one({"_id": target["_id"]}, {"$set": changes})

    return {
        "message": "Report submitted successfully",
        "report_id": str(result.inserted_id)
    }


@router.get("/admin/all")
def get_all_reports(admin: dict = Depends(current_admin)):
    all_reports = list(reports.find().sort("created_at", -1))

    formatted = []
    for r in all_reports:
        r["_id"] = str(r["_id"])
        formatted.append(r)

    return {"reports": formatted}


@router.patch("/admin/{report_id}")
def update_report_status(
    report_id: str, status: str, admin: dict = Depends(current_admin)
):
    if status not in ["pending", "reviewed", "resolved", "dismissed"]:
        raise HTTPException(status_code=400, detail="Invalid status")

    obj_id = parse_id(report_id, "report ID")
    report = reports.find_one({"_id": obj_id})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    reports.update_one(
        {"_id": obj_id},
        {"$set": {"status": status}}
    )

    # If report against user is resolved, count as valid report (only once)
    if status == "resolved" and report.get("status") != "resolved" and report["target_type"] == "user" and report.get("target_user_email"):
        users.update_one(
            {"email": report["target_user_email"]},
            {"$inc": {"valid_reports_count": 1}}
        )

    return {"message": f"Report marked as {status}"}