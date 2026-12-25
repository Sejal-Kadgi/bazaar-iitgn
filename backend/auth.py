"""Works out who is calling the API and what they may do."""
from datetime import datetime, timedelta, timezone

import jwt
from bson import ObjectId
from bson.errors import InvalidId
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth import exceptions as google_exceptions
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from config import (
    ADMIN_EMAILS,
    ALLOWED_EMAIL_DOMAIN,
    FIREBASE_PROJECT_ID,
    SESSION_SECRET,
)
from database import users

SESSION_DAYS = 7
SESSION_ALGORITHM = "HS256"

bearer = HTTPBearer(auto_error=False)


def is_allowed_email(email: str) -> bool:
    return email.endswith(ALLOWED_EMAIL_DOMAIN) or email in ADMIN_EMAILS


def is_admin_user(user: dict) -> bool:
    """Admins are listed in ADMIN_EMAILS or were promoted by an existing admin.

    A stored role alone is not trusted, because older versions let anyone set it.
    """
    if user.get("email") in ADMIN_EMAILS:
        return True
    return user.get("role") == "admin" and bool(user.get("admin_granted_by"))


def role_of(user: dict) -> str:
    return "admin" if is_admin_user(user) else "user"


def verify_google_login(token: str) -> dict:
    """Check a Firebase ID token with Google and return its details."""
    try:
        claims = google_id_token.verify_firebase_token(
            token,
            google_requests.Request(),
            audience=FIREBASE_PROJECT_ID,
            clock_skew_in_seconds=10,
        )
    except google_exceptions.TransportError:
        raise HTTPException(503, "Could not reach Google. Please try again.")
    except (ValueError, google_exceptions.GoogleAuthError):
        raise HTTPException(401, "Google sign-in could not be verified")

    issuer = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
    if not claims or claims.get("iss") != issuer:
        raise HTTPException(401, "Google sign-in could not be verified")
    return claims


def create_session(user: dict, method: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": user["email"],
            "method": method,
            "version": user.get("session_version", 0),
            "iat": now,
            "exp": now + timedelta(days=SESSION_DAYS),
        },
        SESSION_SECRET,
        algorithm=SESSION_ALGORITHM,
    )


def user_from_token(token: str) -> dict:
    """Return the signed-in user, or raise 401 or 403."""
    try:
        claims = jwt.decode(
            token,
            SESSION_SECRET,
            algorithms=[SESSION_ALGORITHM],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError:
        raise HTTPException(401, "Please log in again")

    user = users.find_one({"email": claims["sub"]})
    if not user or claims.get("version") != user.get("session_version", 0):
        raise HTTPException(401, "Please log in again")
    if not is_allowed_email(user["email"]):
        raise HTTPException(403, "This account is not allowed")
    if user.get("banned"):
        raise HTTPException(403, "This account has been suspended")

    user["login_method"] = claims.get("method")
    return user


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict:
    if credentials is None:
        raise HTTPException(401, "Please log in")
    return user_from_token(credentials.credentials)


def optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
) -> dict | None:
    """For public pages that show more to people who are signed in."""
    return user_from_token(credentials.credentials) if credentials else None


def current_admin(user: dict = Depends(current_user)) -> dict:
    if not is_admin_user(user):
        raise HTTPException(403, "Not authorized")
    return user


def require_self(email: str, user: dict) -> str:
    """Allow access only to the signed-in person's own records."""
    if email.strip().lower() != user["email"]:
        raise HTTPException(403, "Not authorized")
    return user["email"]


def parse_id(value: str, name: str = "ID") -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(400, f"Invalid {name}")
