from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from supabase_connection import (
    get_supabase_client,
    is_missing_table_error,
    is_supabase_configured,
)

DISPLAY_NAMES = {
    "ansh": "Ansh",
    "anisha": "Anisha",
}


def _partner_of(slug: str) -> str:
    return "anisha" if slug == "ansh" else "ansh"


def _normalize_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _normalize_url(value: str | None) -> str | None:
    cleaned = _normalize_optional_text(value)
    if cleaned is None:
        return None
    if "://" not in cleaned:
        first_segment = cleaned.split("/", 1)[0]
        if ":" in first_segment:
            raise ValueError("Link must be a valid http or https URL")
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc or "." not in parsed.netloc:
        raise ValueError("Link must be a valid http or https URL")
    return cleaned


def _serialize_item(row: dict[str, Any], *, viewer_slug: str) -> dict[str, Any]:
    is_owner = row.get("owner_slug") == viewer_slug
    return {
        "id": row["id"],
        "owner_slug": row["owner_slug"],
        "title": row["title"],
        "url": row.get("url"),
        "price": row.get("price"),
        "notes": row.get("notes"),
        "priority": row.get("priority", "medium"),
        "received": bool(row.get("received", False)),
        # Never expose purchase status to the list owner so gifts stay a surprise.
        "purchased": None if is_owner else bool(row.get("purchased", False)),
        "purchased_at": None if is_owner else row.get("purchased_at"),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def get_wishlist_overview(viewer_slug: str) -> dict[str, Any]:
    partner_slug = _partner_of(viewer_slug)
    mine: list[dict[str, Any]] = []
    partner: list[dict[str, Any]] = []

    if is_supabase_configured():
        supabase = get_supabase_client()
        try:
            response = (
                supabase.table("wishlist_items")
                .select("*")
                .order("received", desc=False)
                .order("created_at", desc=True)
                .execute()
            )
            rows = response.data or []
        except Exception as exc:
            if is_missing_table_error(exc):
                rows = []
            else:
                raise

        for row in rows:
            serialized = _serialize_item(row, viewer_slug=viewer_slug)
            if row.get("owner_slug") == viewer_slug:
                mine.append(serialized)
            elif row.get("owner_slug") == partner_slug:
                partner.append(serialized)

    return {
        "mine": mine,
        "partner": partner,
        "my_slug": viewer_slug,
        "my_name": DISPLAY_NAMES.get(viewer_slug, viewer_slug.title()),
        "partner_slug": partner_slug,
        "partner_name": DISPLAY_NAMES.get(partner_slug, partner_slug.title()),
    }


def create_item(
    owner_slug: str,
    *,
    title: str,
    url: str | None = None,
    price: str | None = None,
    notes: str | None = None,
    priority: str = "medium",
) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")

    clean_title = title.strip()
    if not clean_title:
        raise ValueError("Item title cannot be empty")

    clean_url = _normalize_url(url)
    clean_price = _normalize_optional_text(price)
    clean_notes = _normalize_optional_text(notes)
    now = datetime.now(timezone.utc).isoformat()

    supabase = get_supabase_client()
    response = (
        supabase.table("wishlist_items")
        .insert(
            {
                "owner_slug": owner_slug,
                "title": clean_title,
                "url": clean_url,
                "price": clean_price,
                "notes": clean_notes,
                "priority": priority,
                "purchased": False,
                "purchased_at": None,
                "received": False,
                "created_at": now,
                "updated_at": now,
            }
        )
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise RuntimeError("Failed to create wishlist item")
    return _serialize_item(rows[0], viewer_slug=owner_slug)


def _fetch_item(item_id: str) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    supabase = get_supabase_client()
    response = (
        supabase.table("wishlist_items")
        .select("*")
        .eq("id", item_id)
        .limit(1)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise LookupError("Wishlist item not found")
    return rows[0]


def update_item(
    item_id: str,
    owner_slug: str,
    *,
    fields_set: set[str],
    title: str | None = None,
    url: str | None = None,
    price: str | None = None,
    notes: str | None = None,
    priority: str | None = None,
    received: bool | None = None,
) -> dict[str, Any]:
    existing = _fetch_item(item_id)
    if existing.get("owner_slug") != owner_slug:
        raise PermissionError("You can only edit items on your own wishlist")

    patch: dict[str, Any] = {"updated_at": datetime.now(timezone.utc).isoformat()}
    if "title" in fields_set:
        if title is None or not title.strip():
            raise ValueError("Item title cannot be empty")
        patch["title"] = title.strip()
    if "url" in fields_set:
        patch["url"] = _normalize_url(url)
    if "price" in fields_set:
        patch["price"] = _normalize_optional_text(price)
    if "notes" in fields_set:
        patch["notes"] = _normalize_optional_text(notes)
    if "priority" in fields_set and priority is not None:
        patch["priority"] = priority
    if "received" in fields_set and received is not None:
        patch["received"] = received

    supabase = get_supabase_client()
    response = (
        supabase.table("wishlist_items")
        .update(patch)
        .eq("id", item_id)
        .eq("owner_slug", owner_slug)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise LookupError("Wishlist item not found")
    return _serialize_item(rows[0], viewer_slug=owner_slug)


def set_item_purchased(
    item_id: str,
    viewer_slug: str,
    *,
    purchased: bool,
) -> dict[str, Any]:
    existing = _fetch_item(item_id)
    if existing.get("owner_slug") == viewer_slug:
        raise PermissionError("You cannot mark your own wishlist item as purchased")

    now = datetime.now(timezone.utc).isoformat()
    patch: dict[str, Any] = {
        "purchased": purchased,
        "purchased_at": now if purchased else None,
        "updated_at": now,
    }
    supabase = get_supabase_client()
    response = (
        supabase.table("wishlist_items")
        .update(patch)
        .eq("id", item_id)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise LookupError("Wishlist item not found")
    return _serialize_item(rows[0], viewer_slug=viewer_slug)


def delete_item(item_id: str, owner_slug: str) -> None:
    existing = _fetch_item(item_id)
    if existing.get("owner_slug") != owner_slug:
        raise PermissionError("You can only delete items on your own wishlist")

    supabase = get_supabase_client()
    response = (
        supabase.table("wishlist_items")
        .delete()
        .eq("id", item_id)
        .eq("owner_slug", owner_slug)
        .execute()
    )
    rows = response.data or []
    if not rows:
        raise LookupError("Wishlist item not found")
