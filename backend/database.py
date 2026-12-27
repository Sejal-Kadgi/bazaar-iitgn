from pymongo import MongoClient

from config import MONGO_DB_NAME, MONGO_URI

client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=10000)
db = client[MONGO_DB_NAME]

users = db["users"]
listings = db["listings"]
offers = db["offers"]
watchlist = db["watchlist"]
notifications = db["notifications"]
reports = db["reports"]
messages = db["messages"]
chats=db["chats"]
transactions = db["transactions"]
reviews = db["reviews"]
conversations = db["conversations"]
moderation_log = db["moderation_log"]
