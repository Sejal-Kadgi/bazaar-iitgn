"""Read-only summary of the database. It never changes any data.

Run from the backend folder:  python -m scripts.check_data
"""
from collections import Counter

COLLECTIONS = [
    "users", "listings", "offers", "transactions", "reviews", "watchlist",
    "notifications", "reports", "conversations", "messages",
]
# Only the fields needed for the checks are downloaded.
FIELDS = {
    "users": ["email", "role", "auth_provider"],
    "listings": ["created_at", "hostel"],
    "watchlist": ["user_email", "listing_id"],
    "notifications": ["user_email"],
    "reviews": ["transaction_id", "reviewer_email"],
}


def count_duplicates(keys):
    return sum(count - 1 for count in Counter(keys).values() if count > 1)


def build_report(db):
    docs = {
        name: list(db[name].find({}, {field: 1 for field in FIELDS.get(name, ["_id"])}))
        for name in COLLECTIONS
    }
    users = docs["users"]

    return {
        "counts": {name: len(items) for name, items in docs.items()},
        "admins": [u.get("email") for u in users if u.get("role") == "admin"],
        "google_accounts_with_password": [
            u.get("email") for u in users if u.get("auth_provider") == "both"
        ],
        "duplicate_user_emails": count_duplicates(
            str(u.get("email", "")).strip().lower() for u in users
        ),
        "duplicate_watchlist_entries": count_duplicates(
            (w.get("user_email"), w.get("listing_id")) for w in docs["watchlist"]
        ),
        "duplicate_reviews": count_duplicates(
            (r.get("transaction_id"), r.get("reviewer_email")) for r in docs["reviews"]
        ),
        "listings_without_created_at": sum("created_at" not in i for i in docs["listings"]),
        "hostel_values": dict(Counter(str(i.get("hostel", "")) for i in docs["listings"])),
        "notifications_without_user_email": sum(
            "user_email" not in n for n in docs["notifications"]
        ),
    }


def main():
    from database import db

    print(f"Database: {db.name} (read-only check)")
    for name, value in build_report(db).items():
        print(f"\n{name}:")
        if isinstance(value, dict):
            for key, count in value.items():
                print(f"  {key or '(blank)'}: {count}")
        elif isinstance(value, list):
            print("  " + ("\n  ".join(map(str, value)) or "none"))
        else:
            print(f"  {value}")


if __name__ == "__main__":
    main()
