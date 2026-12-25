import time
from collections import defaultdict, deque
from datetime import datetime

import bcrypt
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field

from auth import (
    create_session,
    current_user,
    is_allowed_email,
    role_of,
    verify_google_login,
)
from database import users

router = APIRouter(prefix="/auth", tags=["Auth"])

MAX_FAILED_LOGINS = 10
FAILED_LOGIN_WINDOW = 15 * 60  # seconds
MAX_TRACKED_EMAILS = 10_000
failed_logins: dict[str, deque] = defaultdict(deque)

# Compared when an account has no usable password, so timing gives nothing away.
UNUSED_HASH = bcrypt.hashpw(b"unused", bcrypt.gensalt()).decode()


class LoginSchema(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)


class GoogleLoginSchema(BaseModel):
    id_token: str = Field(min_length=1, max_length=5000)


class SetPasswordSchema(BaseModel):
    new_password: str = Field(max_length=200)
    current_password: str = Field("", max_length=200)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed_password.encode("utf-8"))
    except ValueError:
        return False


def has_usable_password(user: dict) -> bool:
    """Only passwords set after Google confirmed the email are accepted.

    Older versions let anyone set a password for any address.
    """
    return bool(user.get("password") and user.get("password_verified"))


def session_response(message: str, user: dict, method: str) -> dict:
    return {
        "message": message,
        "token": create_session(user, method),
        "user": {
            "email": user["email"],
            "role": role_of(user),
            "auth_provider": user.get("auth_provider", "google"),
            "has_password": has_usable_password(user),
        },
    }


def check_login_limit(email: str):
    attempts = failed_logins.get(email)
    while attempts and attempts[0] < time.monotonic() - FAILED_LOGIN_WINDOW:
        attempts.popleft()
    if attempts and len(attempts) >= MAX_FAILED_LOGINS:
        raise HTTPException(
            429, "Too many attempts. Try again in 15 minutes or continue with Google."
        )


def record_failed_login(email: str):
    if len(failed_logins) >= MAX_TRACKED_EMAILS:
        failed_logins.clear()
    failed_logins[email].append(time.monotonic())


@router.post("/login")
def login(data: LoginSchema):
    email = data.email.strip().lower()
    check_login_limit(email)

    user = users.find_one({"email": email})
    usable = bool(user and has_usable_password(user))
    matches = verify_password(
        data.password.strip(), user["password"] if usable else UNUSED_HASH
    )

    if not (usable and matches):
        record_failed_login(email)
        raise HTTPException(
            401,
            "Incorrect email or password. If you have not set a password yet, "
            "continue with Google and add one from your profile.",
        )

    failed_logins.pop(email, None)
    if not is_allowed_email(email):
        raise HTTPException(403, "Only IITGN emails are allowed")
    if user.get("banned"):
        raise HTTPException(403, "This account has been suspended")
    return session_response("Login successful", user, "password")


@router.post("/firebase-login")
def firebase_login(data: GoogleLoginSchema):
    claims = verify_google_login(data.id_token)
    email = str(claims.get("email", "")).strip().lower()

    if not email or claims.get("email_verified") is not True:
        raise HTTPException(403, "Google has not verified this email address")
    if not is_allowed_email(email):
        raise HTTPException(403, "Only IITGN emails are allowed")

    now = datetime.utcnow()
    name = str(claims.get("name") or "").strip()[:100]
    photo = str(claims.get("picture") or "").strip()[:500]

    existing = users.find_one({"email": email})
    if existing and existing.get("banned"):
        raise HTTPException(403, "This account has been suspended")

    changes = {"email_verified": True, "google_linked": True, "updated_at": now}
    if photo:
        changes["photo"] = photo
    if existing:
        if name and not existing.get("full_name"):
            changes["full_name"] = name
        changes["auth_provider"] = "both" if existing.get("password") else "google"

    new_account = {
        "password": None,
        "role": "user",
        "auth_provider": "google",
        "full_name": name,
        "photo": photo,
        "phone": "",
        "hostel": "",
        "banned": False,
        "created_at": now,
        "completed_trades": 0,
        "reviews_received_count": 0,
        "average_rating": 0,
        "valid_reports_count": 0,
        "karma_score": 10,
    }
    users.update_one(
        {"email": email},
        {
            "$set": changes,
            "$setOnInsert": {k: v for k, v in new_account.items() if k not in changes},
        },
        upsert=True,
    )
    return session_response(
        "Google login successful", users.find_one({"email": email}), "google"
    )


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return {
        "email": user["email"],
        "role": role_of(user),
        "has_password": has_usable_password(user),
    }


@router.post("/set-password")
def set_password(data: SetPasswordSchema, user: dict = Depends(current_user)):
    """Add or change a password. Signs out every other session."""
    password = data.new_password.strip()
    if len(password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters long")
    if len(password.encode("utf-8")) > 72:
        raise HTTPException(400, "Password must be 72 characters or fewer")

    # A Google session already proves ownership; a password session must confirm it.
    if user["login_method"] != "google":
        check_login_limit(user["email"])
        if not verify_password(data.current_password.strip(), user.get("password") or ""):
            record_failed_login(user["email"])
            raise HTTPException(400, "Current password is incorrect")

    users.update_one(
        {"email": user["email"]},
        {
            "$set": {
                "password": hash_password(password),
                "password_verified": True,
                "auth_provider": "both",
                "updated_at": datetime.utcnow(),
            },
            "$inc": {"session_version": 1},
        },
    )
    failed_logins.pop(user["email"], None)
    updated = users.find_one({"email": user["email"]})
    return session_response("Password saved", updated, user["login_method"])
