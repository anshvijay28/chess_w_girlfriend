from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from supabase_connection import (
    get_supabase_client,
    is_missing_table_error,
    is_supabase_configured,
)


def list_notes(*, author_slug: str | None = None) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    try:
        query = supabase.table("dev_notes").select("*")
        if author_slug:
            query = query.eq("author_slug", author_slug)
        response = (
            query.order("done", desc=False).order("created_at", desc=True).execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return []
        raise
    return response.data or []


def create_note(
    content: str,
    category: str = "reminder",
    *,
    author_slug: str = "ansh",
) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    clean = content.strip()
    if not clean:
        raise ValueError("Note content cannot be empty")
    now = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()
    response = (
        supabase.table("dev_notes")
        .insert(
            {
                "content": clean,
                "category": category,
                "author_slug": author_slug,
                "done": False,
                "created_at": now,
                "updated_at": now,
            }
        )
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise RuntimeError("Failed to save note")
    return rows[0]


def update_note(
    note_id: str,
    *,
    content: str | None = None,
    category: str | None = None,
    done: bool | None = None,
) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    patch: dict[str, Any] = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if content is not None:
        clean = content.strip()
        if not clean:
            raise ValueError("Note content cannot be empty")
        patch["content"] = clean
    if category is not None:
        patch["category"] = category
    if done is not None:
        patch["done"] = done

    supabase = get_supabase_client()
    response = (
        supabase.table("dev_notes").update(patch).eq("id", note_id).execute()
    )
    rows = response.data or []
    if not rows:
        raise ValueError("Note not found")
    return rows[0]


def delete_note(note_id: str) -> None:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    supabase = get_supabase_client()
    response = supabase.table("dev_notes").delete().eq("id", note_id).execute()
    rows = response.data or []
    if not rows:
        raise ValueError("Note not found")
