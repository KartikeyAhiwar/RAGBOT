from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from ChatBot import get_response
import storage
import uvicorn

app = FastAPI(title="ChatBot API")

# Serve frontend static files
app.mount("/static", StaticFiles(directory="frontend"), name="static")

# Active conversation state
_current_conv_id: str | None = None
_current_messages: list = []  # in-memory message history for active conversation


def _set_active_conversation(conv_id: str):
    global _current_conv_id, _current_messages
    _current_conv_id = conv_id
    messages = storage.get_messages(conv_id)
    # Reconstruct format expected by ChatBot.get_response
    _current_messages = [{"role": m["role"], "content": m["content"]} for m in messages]


# ===== ROUTES =====

@app.get("/")
async def root():
    return FileResponse("frontend/index.html")


# ----- Conversation Management -----

@app.get("/api/conversations")
async def list_conversations():
    return storage.list_conversations()


@app.post("/api/conversations/new")
async def new_conversation():
    """Create a brand-new conversation and make it active."""
    global _current_conv_id, _current_messages
    conv_id = storage.create_conversation()
    _current_conv_id = conv_id
    _current_messages = []
    return {"id": conv_id, "title": "New Chat"}


@app.get("/api/conversations/{conv_id}")
async def get_conversation(conv_id: str):
    conv = storage.get_conversation(conv_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conv


@app.post("/api/conversations/{conv_id}/load")
async def load_conversation(conv_id: str):
    """Switch the active conversation to an existing one."""
    conv = storage.get_conversation(conv_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    _set_active_conversation(conv_id)
    return conv


@app.delete("/api/conversations/{conv_id}")
async def delete_conversation(conv_id: str):
    global _current_conv_id, _current_messages
    deleted = storage.delete_conversation(conv_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found")
    # If the active conversation was deleted, clear state
    if _current_conv_id == conv_id:
        _current_conv_id = None
        _current_messages = []
    return {"status": "deleted"}


# ----- Chat -----

class ChatRequest(BaseModel):
    message: str


@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest):
    global _current_conv_id, _current_messages

    if not req.message.strip():
        return JSONResponse(status_code=400, content={"error": "Message cannot be empty."})

    # Auto-create a conversation if none is active
    if _current_conv_id is None:
        _current_conv_id = storage.create_conversation()
        _current_messages = []

    user_text = req.message.strip()

    # Save user message to storage
    storage.add_message(_current_conv_id, "user", user_text)

    # Get AI reply (pass in-memory history for context)
    _current_messages.append({"role": "user", "content": user_text})
    reply = get_response_with_history(_current_messages)

    # Save assistant reply to storage
    storage.add_message(_current_conv_id, "assistant", reply)
    _current_messages.append({"role": "assistant", "content": reply})

    # Return reply + updated conversation info
    conv = storage.get_conversation(_current_conv_id)
    return {
        "reply": reply,
        "conv_id": _current_conv_id,
        "conv_title": conv["title"] if conv else "Chat",
    }


# ===== HELPER =====

import requests as _requests
import os as _os

_API_KEY = _os.getenv("GROQ_API_KEY")
_API_URL = "https://api.groq.com/openai/v1/chat/completions"
_MODEL = "llama-3.3-70b-versatile"


def get_response_with_history(messages: list) -> str:
    """Call Groq API with full message history."""
    if not _API_KEY:
        return "Error: GROQ_API_KEY environment variable is not set."
    try:
        response = _requests.post(
            _API_URL,
            headers={"Authorization": f"Bearer {_API_KEY}", "Content-Type": "application/json"},
            json={"model": _MODEL, "messages": messages, "temperature": 0.6},
            timeout=30,
        )
        response.raise_for_status()
        data = response.json()
        if data.get("choices"):
            return data["choices"][0]["message"]["content"]
        return f"API Error: {data}"
    except _requests.exceptions.HTTPError as e:
        try:
            return f"HTTP Error: {e.response.json()}"
        except Exception:
            return f"HTTP Error: {e}"
    except Exception as e:
        return f"Error: {e}"


if __name__ == "__main__":
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
