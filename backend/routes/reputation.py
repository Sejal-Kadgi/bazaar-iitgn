from fastapi import APIRouter, Depends, HTTPException

from auth import current_user
from database import offers, users
from trust import trust_label, trust_score

router = APIRouter(prefix="/reputation", tags=["Reputation"])


@router.get("/{email}")
def get_reputation(email: str, viewer: dict = Depends(current_user)):
    email = email.strip().lower()
    user = users.find_one({"email": email})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    completed = offers.count_documents(
        {"$or": [{"buyer_email": email}, {"seller_email": email}], "status": "completed"}
    )
    score = trust_score(user, completed)
    return {
        "email": email,
        "karma_score": score,
        "completed_trades": completed,
        "average_rating": user.get("average_rating", 0),
        "reviews_received_count": user.get("reviews_received_count", 0),
        "trust_badge": trust_label(score),
    }
