import logging

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import cloudinary
import cloudinary.uploader
import os
from pymongo.errors import PyMongoError

from config import ALLOWED_ORIGINS
from database import client

logger = logging.getLogger(__name__)

cloudinary.config(
    cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
    api_key=os.getenv("CLOUDINARY_API_KEY"),
    api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    secure=True
)

from routes import auth, listings, offers, user, admin, watchlist, chat 
from routes import transactions, reviews, reports, reputation, notifications

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    max_age=7200,  # browsers may remember the permission check for 2 hours
)

app.include_router(auth.router)
app.include_router(listings.router)
app.include_router(offers.router)
app.include_router(user.router)
app.include_router(admin.router)
app.include_router(watchlist.router)
app.include_router(chat.router)
app.include_router(transactions.router)
app.include_router(reviews.router)
app.include_router(reports.router)
app.include_router(reputation.router)
app.include_router(notifications.router)


@app.get("/health", tags=["Health"])
def health():
    """Report whether the API can reach the database."""
    try:
        client.admin.command("ping")
    except PyMongoError:
        logger.exception("Database health check failed")
        raise HTTPException(status_code=503, detail="Database unavailable")
    return {"status": "ok"}
