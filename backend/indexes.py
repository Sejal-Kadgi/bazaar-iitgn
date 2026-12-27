"""Database indexes. They speed up lookups, and the unique ones stop duplicates."""
import logging

from pymongo import ASCENDING, DESCENDING
from pymongo.errors import PyMongoError

logger = logging.getLogger(__name__)

INDEXES = [
    ("users", ["email"], {"unique": True}),
    ("listings", ["owner_email"], {}),
    ("listings", ["is_hidden", "status"], {}),
    ("offers", ["buyer_email", "-updated_at"], {}),
    ("offers", ["seller_email", "-updated_at"], {}),
    (
        "offers",
        ["listing_id", "buyer_email"],
        {
            "unique": True,
            "name": "one_active_offer_per_buyer",
            "partialFilterExpression": {
                "status": {"$in": ["pending", "countered", "accepted"]}
            },
        },
    ),
    (
        "transactions",
        ["offer_id"],
        {"unique": True, "partialFilterExpression": {"offer_id": {"$type": "string"}}},
    ),
    ("reviews", ["transaction_id", "reviewer_email"], {"unique": True}),
    ("reviews", ["reviewee_email", "-created_at"], {}),
    ("watchlist", ["user_email", "listing_id"], {"unique": True}),
    ("watchlist", ["listing_id"], {}),
    ("notifications", ["user_email", "-created_at"], {}),
    ("conversations", ["listing_id", "buyer_email", "seller_email"], {"unique": True}),
    ("conversations", ["buyer_email"], {}),
    ("conversations", ["seller_email"], {}),
    ("reports", ["target_type", "target_id", "status"], {}),
    ("moderation_log", ["-created_at"], {}),
    ("messages", ["conversation_id", "timestamp"], {}),
]


def create_indexes(db):
    """Safe to run every time: existing indexes and all data are left alone."""
    for collection, fields, options in INDEXES:
        keys = [
            (field.lstrip("-"), DESCENDING if field.startswith("-") else ASCENDING)
            for field in fields
        ]
        try:
            db[collection].create_index(keys, **options)
        except PyMongoError:
            # For example, old duplicate records. The site still works without it.
            logger.exception("Could not create index %s on %s", fields, collection)
