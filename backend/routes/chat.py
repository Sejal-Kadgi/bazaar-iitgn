import asyncio
import logging
from datetime import datetime
from typing import Dict, List

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from pymongo.errors import DuplicateKeyError

from auth import current_user, parse_id, require_self, user_from_token
from config import ALLOWED_ORIGINS
from database import conversations, listings, messages, users
from limits import allow, limited_user
from moderation import is_out_of_view

router = APIRouter(prefix="/chat", tags=["Chat"])
logger = logging.getLogger(__name__)

MAX_MESSAGE_LENGTH = 2000
AUTH_TIMEOUT = 10  # seconds
CLOSE_NOT_ALLOWED = 1008


class CreateConversationSchema(BaseModel):
    listing_id: str


class ConnectionManager:
    """Open chat connections, held in memory by this server process."""

    def __init__(self):
        self.active_connections: Dict[str, List[WebSocket]] = {}
        self.emails: Dict[WebSocket, str] = {}

    def connect(self, conversation_id: str, websocket: WebSocket, email: str):
        self.emails[websocket] = email
        self.active_connections.setdefault(conversation_id, []).append(websocket)

    def is_viewing(self, conversation_id: str, email: str) -> bool:
        sockets = list(self.active_connections.get(conversation_id, []))
        return any(self.emails.get(socket) == email for socket in sockets)

    def disconnect(self, conversation_id: str, websocket: WebSocket):
        self.emails.pop(websocket, None)
        connections = self.active_connections.get(conversation_id, [])
        if websocket in connections:
            connections.remove(websocket)
        if not connections:
            self.active_connections.pop(conversation_id, None)

    async def broadcast_to_conversation(self, conversation_id: str, data: dict):
        for connection in list(self.active_connections.get(conversation_id, [])):
            try:
                await connection.send_json(data)
            except Exception:
                self.disconnect(conversation_id, connection)


manager = ConnectionManager()


def serialize(conversation: dict) -> dict:
    conversation["_id"] = str(conversation["_id"])
    for field in ("created_at", "last_message_at"):
        value = conversation.get(field)
        conversation[field] = value.isoformat() if value else None
    return conversation


def side_of(conversation: dict, email: str) -> str:
    return "buyer" if email == conversation["buyer_email"] else "seller"


def with_details(items: list[dict], email: str) -> list[dict]:
    """Add the item, the other person and unread messages, newest activity first."""
    listing_ids = [
        ObjectId(item["listing_id"]) for item in items if ObjectId.is_valid(item["listing_id"])
    ]
    found = {
        str(item["_id"]): item
        for item in listings.find(
            {"_id": {"$in": listing_ids}},
            {"title": 1, "price": 1, "status": 1, "images": {"$slice": 1}},
        )
    }
    others = {
        item["_id"]: item["seller_email" if side_of(item, email) == "buyer" else "buyer_email"]
        for item in items
    }
    names = {
        person["email"]: person.get("full_name")
        for person in users.find(
            {"email": {"$in": list(others.values())}}, {"email": 1, "full_name": 1}
        )
    }

    items.sort(
        key=lambda item: item.get("last_message_at") or item.get("created_at") or datetime.min,
        reverse=True,
    )
    for item in items:
        other = others[item["_id"]]
        item["other_email"] = other
        item["other_name"] = names.get(other) or other.split("@")[0]
        listing = found.get(item["listing_id"], {})
        item["listing_title"] = listing.get("title") or "Removed item"
        item["listing_price"] = listing.get("price")
        item["listing_status"] = listing.get("status", "available")
        item["listing_image"] = (listing.get("images") or [""])[0]
        item["my_role"] = side_of(item, email)
        item["unread"] = item.get(f"{item['my_role']}_unread", 0)
        serialize(item)
    return items


def find_own_conversation(conversation_id: str, user: dict) -> dict:
    """Return a conversation only if the user takes part in it."""
    conversation = conversations.find_one(
        {"_id": parse_id(conversation_id, "conversation ID")}
    )
    if not conversation or user["email"] not in (
        conversation["buyer_email"],
        conversation["seller_email"],
    ):
        raise HTTPException(404, "Conversation not found")
    return conversation


@router.post("/conversation")
def create_or_get_conversation(
    data: CreateConversationSchema, user: dict = Depends(limited_user("chats"))
):
    listing = listings.find_one({"_id": parse_id(data.listing_id, "listing ID")})
    if not listing:
        raise HTTPException(404, "Listing not found")
    if listing["owner_email"] == user["email"]:
        raise HTTPException(400, "You cannot chat with yourself")

    details = {
        "listing_id": data.listing_id,
        "buyer_email": user["email"],
        "seller_email": listing["owner_email"],
    }
    existing = conversations.find_one(details)
    if existing:
        return {"message": "Conversation exists", "conversation": serialize(existing)}
    if is_out_of_view(listing):
        raise HTTPException(404, "Listing not found")

    conversation = {**details, "created_at": datetime.utcnow()}
    try:
        conversation["_id"] = conversations.insert_one(conversation).inserted_id
    except DuplicateKeyError:  # opened twice at the same moment
        conversation = conversations.find_one(details)
    return {"message": "Conversation created", "conversation": serialize(conversation)}


@router.get("/conversation/{conversation_id}/messages")
def get_messages(conversation_id: str, user: dict = Depends(current_user)):
    conversation = find_own_conversation(conversation_id, user)
    unread = f"{side_of(conversation, user['email'])}_unread"
    if conversation.get(unread):
        conversations.update_one({"_id": conversation["_id"]}, {"$set": {unread: 0}})
    data = list(messages.find({"conversation_id": conversation_id}).sort("timestamp", 1))
    for message in data:
        message["_id"] = str(message["_id"])
        timestamp = message.get("timestamp")
        message["timestamp"] = timestamp.isoformat() if timestamp else None
    return {"messages": data}


@router.get("/user/{email}")
def get_user_conversations(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = conversations.find({"$or": [{"buyer_email": email}, {"seller_email": email}]})
    return {"conversations": with_details(list(data), email)}


@router.get("/seller/{email}/conversations")
def get_seller_conversations(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = conversations.find({"seller_email": email})
    return {"conversations": with_details(list(data), email)}


def save_message(conversation: dict, token: str, content: str) -> dict:
    # Checked for every message, so suspending someone takes effect at once.
    sender = user_from_token(token)["email"]
    receiver = (
        conversation["seller_email"]
        if sender == conversation["buyer_email"]
        else conversation["buyer_email"]
    )
    message = {
        "conversation_id": str(conversation["_id"]),
        "sender_email": sender,
        "receiver_email": receiver,
        "content": content,
        "message_type": "text",
        "timestamp": datetime.utcnow(),
    }
    message_id = messages.insert_one(message).inserted_id

    # Keep the inbox up to date without reading every message again
    changes = {
        "$set": {"last_message_at": message["timestamp"], "last_message": content[:100]}
    }
    if not manager.is_viewing(message["conversation_id"], receiver):
        changes["$inc"] = {f"{side_of(conversation, receiver)}_unread": 1}
    conversations.update_one({"_id": conversation["_id"]}, changes)
    return {**message, "_id": str(message_id), "timestamp": message["timestamp"].isoformat()}


async def authenticate(websocket: WebSocket, conversation_id: str):
    """The first message must be {"type": "auth", "token": "..."}.

    The token is not accepted in the address, because addresses are often logged.
    """
    data = await asyncio.wait_for(websocket.receive_json(), AUTH_TIMEOUT)
    token = data.get("token") if isinstance(data, dict) else None
    if not isinstance(token, str):
        raise HTTPException(401, "Please log in")
    user = await run_in_threadpool(user_from_token, token)
    conversation = await run_in_threadpool(find_own_conversation, conversation_id, user)
    return token, user["email"], conversation


@router.websocket("/ws/{conversation_id}")
async def websocket_chat(websocket: WebSocket, conversation_id: str):
    origin = websocket.headers.get("origin")
    if origin and origin.rstrip("/") not in ALLOWED_ORIGINS:
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return

    await websocket.accept()
    try:
        token, email, conversation = await authenticate(websocket, conversation_id)
    except WebSocketDisconnect:
        return
    except HTTPException as error:
        await websocket.send_json({"error": error.detail})
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return
    except (asyncio.TimeoutError, ValueError, KeyError):
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return

    manager.connect(conversation_id, websocket, email)
    try:
        await websocket.send_json({"type": "ready"})
        while True:
            try:
                data = await websocket.receive_json()
            except (ValueError, KeyError):
                await websocket.send_json({"error": "Message could not be read"})
                continue

            content = data.get("content") if isinstance(data, dict) else None
            content = content.strip() if isinstance(content, str) else ""
            if not content or len(content) > MAX_MESSAGE_LENGTH:
                await websocket.send_json(
                    {"error": f"Messages must be 1 to {MAX_MESSAGE_LENGTH} characters"}
                )
                continue

            if not allow("messages", email):
                await websocket.send_json(
                    {"error": "You are sending messages too fast. Please wait a minute."}
                )
                continue

            try:
                message = await run_in_threadpool(save_message, conversation, token, content)
            except HTTPException as error:
                await websocket.send_json({"error": error.detail})
                await websocket.close(code=CLOSE_NOT_ALLOWED)
                break
            await manager.broadcast_to_conversation(conversation_id, message)
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("Chat connection failed")
    finally:
        manager.disconnect(conversation_id, websocket)
