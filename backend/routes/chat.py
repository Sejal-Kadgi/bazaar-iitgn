import asyncio
import logging
from datetime import datetime
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel

from auth import current_user, parse_id, require_self, user_from_token
from config import ALLOWED_ORIGINS
from database import conversations, listings, messages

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

    def connect(self, conversation_id: str, websocket: WebSocket):
        self.active_connections.setdefault(conversation_id, []).append(websocket)

    def disconnect(self, conversation_id: str, websocket: WebSocket):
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
    created_at = conversation.get("created_at")
    conversation["created_at"] = created_at.isoformat() if created_at else None
    return conversation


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
    data: CreateConversationSchema, user: dict = Depends(current_user)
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
    if listing.get("is_hidden"):
        raise HTTPException(404, "Listing not found")

    conversation = {**details, "created_at": datetime.utcnow()}
    conversation["_id"] = conversations.insert_one(conversation).inserted_id
    return {"message": "Conversation created", "conversation": serialize(conversation)}


@router.get("/conversation/{conversation_id}/messages")
def get_messages(conversation_id: str, user: dict = Depends(current_user)):
    find_own_conversation(conversation_id, user)
    data = list(messages.find({"conversation_id": conversation_id}).sort("timestamp", 1))
    for message in data:
        message["_id"] = str(message["_id"])
        timestamp = message.get("timestamp")
        message["timestamp"] = timestamp.isoformat() if timestamp else None
    return {"messages": data}


@router.get("/user/{email}")
def get_user_conversations(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = conversations.find(
        {"$or": [{"buyer_email": email}, {"seller_email": email}]}
    ).sort("created_at", -1)
    return {"conversations": [serialize(item) for item in data]}


@router.get("/seller/{email}/conversations")
def get_seller_conversations(email: str, user: dict = Depends(current_user)):
    email = require_self(email, user)
    data = conversations.find({"seller_email": email})
    return {"conversations": [serialize(item) for item in data]}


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
    return token, await run_in_threadpool(find_own_conversation, conversation_id, user)


@router.websocket("/ws/{conversation_id}")
async def websocket_chat(websocket: WebSocket, conversation_id: str):
    origin = websocket.headers.get("origin")
    if origin and origin.rstrip("/") not in ALLOWED_ORIGINS:
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return

    await websocket.accept()
    try:
        token, conversation = await authenticate(websocket, conversation_id)
    except WebSocketDisconnect:
        return
    except HTTPException as error:
        await websocket.send_json({"error": error.detail})
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return
    except (asyncio.TimeoutError, ValueError, KeyError):
        await websocket.close(code=CLOSE_NOT_ALLOWED)
        return

    manager.connect(conversation_id, websocket)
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
