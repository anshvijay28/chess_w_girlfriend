import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

import bcrypt
from fastapi import HTTPException, Request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

SESSION_COOKIE = "cwg_session"
SESSION_MAX_AGE = 60 * 60 * 24 * 30  # 30 days

PASSWORD_HASHES = {
    "ansh": os.getenv("ANSH_PASSWORD_HASH", ""),
    "anisha": os.getenv("ANISHA_PASSWORD_HASH", ""),
}


def _serializer() -> URLSafeTimedSerializer:
    secret = os.getenv("SESSION_SECRET", "dev-only-change-me")
    return URLSafeTimedSerializer(secret, salt="cwg-auth")


def verify_password(player_slug: str, password: str) -> bool:
    hashed = PASSWORD_HASHES.get(player_slug, "")
    if not hashed:
        return False
    return bcrypt.checkpw(password.encode(), hashed.encode())


def create_session_token(player_slug: str) -> str:
    return _serializer().dumps({"player": player_slug})


def read_session_token(token: str) -> str:
    try:
        data = _serializer().loads(token, max_age=SESSION_MAX_AGE)
    except SignatureExpired as exc:
        raise HTTPException(status_code=401, detail="Session expired") from exc
    except BadSignature as exc:
        raise HTTPException(status_code=401, detail="Invalid session") from exc
    player = data.get("player")
    if player not in ("ansh", "anisha"):
        raise HTTPException(status_code=401, detail="Invalid session")
    return player


def get_session_player(request: Request) -> str:
    # Prefer per-tab Bearer token when present so multiple tabs in the same browser
    # can test/simulate different players without colliding on the shared cookie jar.
    auth_header = request.headers.get("authorization", "")
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
        if token:
            return read_session_token(token)

    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return read_session_token(token)


def cookie_settings() -> dict:
    secure = os.getenv("COOKIE_SECURE", "false").lower() == "true"
    return {
        "key": SESSION_COOKIE,
        "httponly": True,
        "secure": secure,
        "samesite": "none" if secure else "lax",
        "max_age": SESSION_MAX_AGE,
        "path": "/",
    }
