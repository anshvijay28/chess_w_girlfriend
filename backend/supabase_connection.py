import os
from pathlib import Path

from dotenv import load_dotenv
from postgrest.exceptions import APIError
from supabase import Client, create_client

load_dotenv(Path(__file__).resolve().parent / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

_supabase_client: Client | None = None


def is_supabase_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_KEY)


def get_supabase_client() -> Client:
    global _supabase_client
    if not is_supabase_configured():
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_KEY must be set in environment variables"
        )

    url = SUPABASE_URL
    key = SUPABASE_KEY
    assert url is not None and key is not None

    if _supabase_client is None:
        _supabase_client = create_client(url, key)
    return _supabase_client


def is_missing_table_error(exc: Exception) -> bool:
    if isinstance(exc, APIError):
        if exc.code == "PGRST205":
            return True
        if exc.message and "Could not find the table" in exc.message:
            return True

    text = str(exc)
    return "Could not find the table" in text or "PGRST205" in text
