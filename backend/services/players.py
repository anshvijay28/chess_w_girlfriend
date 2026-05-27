from typing import Any

from supabase_connection import get_supabase_client, is_missing_table_error, is_supabase_configured


def get_player_by_slug(slug: str) -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("players").select("*").eq("slug", slug).limit(1).execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return None
        raise
    rows = response.data or []
    return rows[0] if rows else None


def get_all_players() -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    response = supabase.table("players").select("*").order("slug").execute()
    return response.data or []


def public_player(row: dict[str, Any]) -> dict[str, str]:
    return {
        "id": row["id"],
        "slug": row["slug"],
        "display_name": row["display_name"],
    }
