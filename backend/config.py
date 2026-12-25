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


MONGO_URI = require_env("MONGO_URI")
MONGO_DB_NAME = os.getenv("MONGO_DB_NAME", "").strip() or "bazaar"
ALLOWED_ORIGINS = parse_origins(os.getenv("ALLOWED_ORIGINS", "") or DEFAULT_ALLOWED_ORIGINS)
