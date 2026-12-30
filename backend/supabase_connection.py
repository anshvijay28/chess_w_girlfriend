import os
import threading
from pathlib import Path

from dotenv import load_dotenv
from postgrest.exceptions import APIError
from supabase import Client, create_client

load_dotenv(Path(__file__).resolve().parent / ".env")

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY")

_thread_local = threading.local()


def is_supabase_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_KEY)


def get_supabase_client() -> Client:
    if not is_supabase_configured():
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_KEY must be set in environment variables"
        )

    url = SUPABASE_URL
    key = SUPABASE_KEY
    assert url is not None and key is not None

    client: Client | None = getattr(_thread_local, "supabase_client", None)
    if client is None:
        client = create_client(url, key)
        _thread_local.supabase_client = client
    return client


def is_missing_table_error(exc: Exception) -> bool:
    if isinstance(exc, APIError):
        if exc.code == "PGRST205":
            return True
        if exc.message and "Could not find the table" in exc.message:
            return True

    text = str(exc)
    return "Could not find the table" in text or "PGRST205" in text


def is_missing_column_error(exc: Exception) -> bool:
    if isinstance(exc, APIError):
        if exc.code == "PGRST204":
            return True
        if exc.message and "Could not find the" in exc.message and "column" in exc.message:
            return True

    text = str(exc)
    return "PGRST204" in text or ("Could not find the" in text and "column" in text)
