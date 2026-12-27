"""The one place where a person's trust score is worked out.

Score out of 100:
  +10 for a verified IITGN email
  +4  for each month on the site, up to 20
  +6  for each completed deal (agreed deals do not count until completed)
  -5  for each report an admin confirmed
"""
from datetime import datetime

from config import ALLOWED_EMAIL_DOMAIN

MAX_AGE_POINTS = 20


def account_age_days(user: dict) -> int:
    created_at = user.get("created_at")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except ValueError:
            return 0
    if not isinstance(created_at, datetime):
        return 0
    return max((datetime.utcnow() - created_at.replace(tzinfo=None)).days, 0)


def is_verified(user: dict) -> bool:
    return bool(user.get("email_verified")) and user["email"].endswith(ALLOWED_EMAIL_DOMAIN)


def trust_score(user: dict, completed_deals: int) -> int:
    score = (
        (10 if is_verified(user) else 0)
        + min(account_age_days(user) // 30 * 4, MAX_AGE_POINTS)
        + completed_deals * 6
        - user.get("valid_reports_count", 0) * 5
    )
    return max(0, min(100, score))


def trust_label(score: int) -> str:
    if score <= 30:
        return "New Seller"
    if score <= 60:
        return "Trusted Seller"
    if score <= 85:
        return "Highly Trusted Seller"
    return "Bazaar Legend"
