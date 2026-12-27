"""Settings read from environment variables (or backend/.env during development)."""
import os

from dotenv import load_dotenv

load_dotenv()

DEFAULT_ALLOWED_ORIGINS = "https://bazaar-iitgn-fpjg.vercel.app"


def require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(
            f"{name} is not set. Copy backend/.env.example to backend/.env and fill it in."
        )
    return value


def parse_origins(value: str) -> list[str]:
    """Turn a comma-separated list of addresses into a clean list."""
    return [origin.strip().rstrip("/") for origin in value.split(",") if origin.strip()]


def parse_emails(value: str) -> frozenset[str]:
    """Turn a comma-separated list of emails into a clean set."""
    return frozenset(e.strip().lower() for e in value.split(",") if e.strip())


def require_secret(name: str) -> str:
    value = require_env(name)
    if len(value) < 32:
        raise RuntimeError(f"{name} must be at least 32 characters long.")
    return value


MONGO_URI = require_env("MONGO_URI")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "").strip() or "bazaar"
ALLOWED_ORIGINS = parse_origins(os.getenv("ALLOWED_ORIGINS", "") or DEFAULT_ALLOWED_ORIGINS)

# Signs login sessions. Changing it logs everyone out.
SESSION_SECRET = require_secret("SESSION_SECRET")
FIREBASE_PROJECT_ID = require_env("FIREBASE_PROJECT_ID")

# Listing photos may only point to this project's own uploads.
_cloud = os.getenv("CLOUDINARY_CLOUD_NAME", "").strip()
IMAGE_URL_PREFIX = f"https://res.cloudinary.com/{_cloud + '/' if _cloud else ''}"

ALLOWED_EMAIL_DOMAIN = "@iitgn.ac.in"
# Admins may use an address outside the campus domain.
ADMIN_EMAILS = parse_emails(os.getenv("ADMIN_EMAILS", ""))
