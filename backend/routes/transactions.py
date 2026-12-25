from fastapi import APIRouter, Depends, HTTPException

from auth import current_user
from database import transactions

router = APIRouter(prefix="/transactions", tags=["Transactions"])


# Transactions are created only by completing an accepted offer (see offers.py).
# Required for buyer review flow from item-details
@router.get("/by-offer/{offer_id}")
def get_transaction_by_offer(offer_id: str, user: dict = Depends(current_user)):
    tx = transactions.find_one({"offer_id": offer_id})

    if not tx or user["email"] not in (tx["buyer_email"], tx["seller_email"]):
        raise HTTPException(status_code=404, detail="Transaction not found")

    tx["id"] = str(tx["_id"])
    del tx["_id"]
    return tx
