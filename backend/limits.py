"""Stops one person from flooding the site.

Counts are kept in memory, so they start again when the server restarts.
"""
import time
from collections import deque
from threading import Lock

from fastapi import Depends, HTTPException

from auth import current_user

MINUTE = 60
HOUR = 60 * MINUTE

# name: (how many, in how many seconds)
LIMITS = {
    "uploads": (100, HOUR),
    "listings": (20, HOUR),
    "offers": (30, HOUR),
    "chats": (30, HOUR),
    "reports": (10, HOUR),
    "messages": (30, MINUTE),
}
MAX_TRACKED = 10_000

recent: dict[tuple[str, str], deque] = {}
lock = Lock()


def allow(name: str, email: str) -> bool:
    """Count one action. Returns False if the person has done too many lately."""
    most, seconds = LIMITS[name]
    now = time.monotonic()
    with lock:
        if len(recent) >= MAX_TRACKED:
            recent.clear()
        times = recent.setdefault((name, email), deque())
        while times and times[0] <= now - seconds:
            times.popleft()
        if len(times) >= most:
            return False
        times.append(now)
        return True


def limited_user(name: str):
    """Like current_user, but also refuses people who go over the limit."""

    def check(user: dict = Depends(current_user)) -> dict:
        if not allow(name, user["email"]):
            raise HTTPException(429, "You are doing that too often. Please try again later.")
        return user

    return check
