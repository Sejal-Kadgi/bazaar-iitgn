from datetime import datetime

from database import notifications


def notify(user_email: str, message: str, listing_id: str, kind: str):
    """Add a notification to a person's dashboard."""
    notifications.insert_one(
        {
            "user_email": user_email,
            "message": message,
            "listing_id": listing_id,
            "type": kind,
            "read": False,
            "created_at": datetime.utcnow(),
        }
    )
