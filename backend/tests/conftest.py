import os
import sys
from pathlib import Path

# Tests never touch a real database. These must be set before the app is imported,
# and they take priority over anything in backend/.env.
os.environ["MONGO_URI"] = "mongodb://localhost:27017"
os.environ["MONGO_DB_NAME"] = "bazaar_test"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:3000, https://example.com/"

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
