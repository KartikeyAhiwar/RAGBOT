"""
storage.py — Manages persistent conversation storage in a local JSON file.
"""
import json
import uuid
import os
from datetime import datetime

STORAGE_FILE = os.path.join(os.path.dirname(__file__), "conversations.json")


def _load_all() -> dict:
    if not os.path.exists(STORAGE_FILE):
        return {}
    try:
        with open(STORAGE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (json.JSONDecodeError, IOError):
        return {}


def _save_all(data: dict):
    with open(STORAGE_FILE, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def create_conversation() -> str:
    """Create a new conversation and return its ID."""
    conv_id = str(uuid.uuid4())
    data = _load_all()
    data[conv_id] = {
        "id": conv_id,
        "title": "New Chat",
        "created_at": datetime.utcnow().isoformat(),
        "updated_at": datetime.utcnow().isoformat(),
        "messages": [],
    }
    _save_all(data)
    return conv_id


def list_conversations() -> list:
    """Return all conversations sorted by most recently updated."""
    data = _load_all()
    convs = list(data.values())
    convs.sort(key=lambda c: c.get("updated_at", ""), reverse=True)
    # Return summary (no messages) for sidebar listing
    return [
        {
            "id": c["id"],
            "title": c["title"],
            "created_at": c["created_at"],
            "updated_at": c["updated_at"],
            "message_count": len(c.get("messages", [])),
        }
        for c in convs
    ]


def get_conversation(conv_id: str) -> dict | None:
    """Return full conversation with messages, or None if not found."""
    data = _load_all()
    return data.get(conv_id)


def add_message(conv_id: str, role: str, content: str):
    """Append a message to a conversation and update its title/timestamp."""
    data = _load_all()
    if conv_id not in data:
        return

    conv = data[conv_id]
    conv["messages"].append({
        "role": role,
        "content": content,
        "timestamp": datetime.utcnow().isoformat(),
    })

    # Auto-set title from first user message (truncated)
    if conv["title"] == "New Chat" and role == "user":
        conv["title"] = content[:60].strip() + ("…" if len(content) > 60 else "")

    conv["updated_at"] = datetime.utcnow().isoformat()
    _save_all(data)


def delete_conversation(conv_id: str) -> bool:
    """Delete a conversation. Returns True if deleted, False if not found."""
    data = _load_all()
    if conv_id not in data:
        return False
    del data[conv_id]
    _save_all(data)
    return True


def get_messages(conv_id: str) -> list:
    """Return just the messages list of a conversation."""
    conv = get_conversation(conv_id)
    if conv is None:
        return []
    return conv.get("messages", [])
