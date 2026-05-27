from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from services import players as players_service
from supabase_connection import get_supabase_client, is_missing_table_error, is_supabase_configured

GAME_TYPE = "chess"


def get_head_to_head() -> dict[str, Any]:
    player_rows = players_service.get_all_players()
    by_slug = {p["slug"]: p for p in player_rows}
    ansh = by_slug.get("ansh")
    anisha = by_slug.get("anisha")
    if not ansh or not anisha:
        return _empty_headline()

    ansh_stats = _get_or_create_stats(ansh["id"])
    anisha_stats = _get_or_create_stats(anisha["id"])

    total_games = ansh_stats["wins"] + ansh_stats["losses"] + ansh_stats["draws"]
    headline = _make_headline(ansh, anisha, ansh_stats, anisha_stats)

    return {
        "total_games": total_games,
        "ansh_wins": ansh_stats["wins"],
        "anisha_wins": anisha_stats["wins"],
        "draws": ansh_stats["draws"],
        "total_moves": ansh_stats["total_moves"] + anisha_stats["total_moves"],
        "total_takebacks": ansh_stats["takebacks_used"] + anisha_stats["takebacks_used"],
        "headline": headline,
        "ansh": _public_stats(ansh, ansh_stats),
        "anisha": _public_stats(anisha, anisha_stats),
    }


def record_game_result(*, white_id: str, black_id: str, result: str, move_count: int) -> None:
    if not is_supabase_configured():
        return
    if result == "1-0":
        _apply_win_loss(white_id, black_id, draw=False)
    elif result == "0-1":
        _apply_win_loss(black_id, white_id, draw=False)
    else:
        _apply_draw(white_id, black_id)
    _add_moves(white_id, move_count // 2 + move_count % 2)
    _add_moves(black_id, move_count // 2)


def increment_moves(player_id: str, count: int) -> None:
    if not is_supabase_configured() or count <= 0:
        return
    _add_moves(player_id, count)


def increment_takebacks(player_id: str, count: int = 1) -> None:
    if not is_supabase_configured():
        return
    stats = _get_or_create_stats(player_id)
    supabase = get_supabase_client()
    supabase.table("player_stats").update(
        {"takebacks_used": stats["takebacks_used"] + count}
    ).eq("id", stats["id"]).execute()


def _apply_win_loss(winner_id: str, loser_id: str, *, draw: bool) -> None:
    winner = _get_or_create_stats(winner_id)
    loser = _get_or_create_stats(loser_id)
    supabase = get_supabase_client()
    now = datetime.now(timezone.utc).isoformat()

    winner_streak = winner["current_streak"] + 1 if winner["current_streak"] >= 0 else 1
    supabase.table("player_stats").update(
        {
            "wins": winner["wins"] + 1,
            "current_streak": winner_streak,
            "best_streak": max(winner["best_streak"], winner_streak),
            "extras": {**winner.get("extras", {}), "last_win_at": now},
        }
    ).eq("id", winner["id"]).execute()

    loser_streak = loser["current_streak"] - 1 if loser["current_streak"] <= 0 else -1
    supabase.table("player_stats").update(
        {
            "losses": loser["losses"] + 1,
            "current_streak": loser_streak,
        }
    ).eq("id", loser["id"]).execute()


def _apply_draw(white_id: str, black_id: str) -> None:
    for player_id in (white_id, black_id):
        stats = _get_or_create_stats(player_id)
        supabase = get_supabase_client()
        supabase.table("player_stats").update(
            {
                "draws": stats["draws"] + 1,
                "current_streak": 0,
            }
        ).eq("id", stats["id"]).execute()


def _add_moves(player_id: str, count: int) -> None:
    if count <= 0:
        return
    stats = _get_or_create_stats(player_id)
    supabase = get_supabase_client()
    supabase.table("player_stats").update(
        {"total_moves": stats["total_moves"] + count}
    ).eq("id", stats["id"]).execute()


def _get_or_create_stats(player_id: str) -> dict[str, Any]:
    if not is_supabase_configured():
        return _default_stats_row(player_id)
    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("player_stats")
            .select("*")
            .eq("player_id", player_id)
            .eq("game_type", GAME_TYPE)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return _default_stats_row(player_id)
        raise
    rows = response.data or []
    if rows:
        return rows[0]
    inserted = (
        supabase.table("player_stats")
        .insert({"player_id": player_id, "game_type": GAME_TYPE})
        .execute()
    )
    return inserted.data[0]


def _public_stats(player: dict[str, Any], stats: dict[str, Any]) -> dict[str, Any]:
    return {
        "player": players_service.public_player(player),
        "wins": stats["wins"],
        "losses": stats["losses"],
        "draws": stats["draws"],
        "current_streak": stats["current_streak"],
        "best_streak": stats["best_streak"],
        "total_moves": stats["total_moves"],
        "takebacks_used": stats["takebacks_used"],
        "extras": stats.get("extras") or {},
    }


def _make_headline(
    ansh: dict, anisha: dict, ansh_stats: dict, anisha_stats: dict
) -> str:
    if ansh_stats["wins"] == anisha_stats["wins"]:
        if ansh_stats["wins"] == 0:
            return "Your love story on the board is just beginning."
        return f"It's tied {ansh_stats['wins']}–{anisha_stats['wins']} — perfectly matched, like always."
    if ansh_stats["wins"] > anisha_stats["wins"]:
        streak = ansh_stats["current_streak"]
        if streak >= 2:
            return f"{ansh['display_name']} is on a {streak}-game heater — but {anisha['display_name']} loves a comeback."
        return f"{ansh['display_name']} leads {ansh_stats['wins']}–{anisha_stats['wins']}."
    streak = anisha_stats["current_streak"]
    if streak >= 2:
        return f"{anisha['display_name']} is on a {streak}-game heater — {ansh['display_name']}, your move."
    return f"{anisha['display_name']} leads {anisha_stats['wins']}–{anisha_stats['wins']}."


def _empty_headline() -> dict[str, Any]:
    return {
        "total_games": 0,
        "ansh_wins": 0,
        "anisha_wins": 0,
        "draws": 0,
        "total_moves": 0,
        "total_takebacks": 0,
        "headline": "Set up Supabase to start tracking your games.",
        "ansh": None,
        "anisha": None,
    }


def _default_stats_row(player_id: str) -> dict[str, Any]:
    return {
        "id": "",
        "player_id": player_id,
        "game_type": GAME_TYPE,
        "wins": 0,
        "losses": 0,
        "draws": 0,
        "current_streak": 0,
        "best_streak": 0,
        "total_moves": 0,
        "takebacks_used": 0,
        "extras": {},
    }
