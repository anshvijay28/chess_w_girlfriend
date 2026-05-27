from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import chess_logic
from services import players as players_service
from services import stats as stats_service
from supabase_connection import get_supabase_client, is_missing_table_error, is_supabase_configured

STARTING_FEN = chess_logic.STARTING_FEN


def list_games(limit: int = 20) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("chess_games")
            .select(
                "session_id, fen, status, turn, winner_id, result, updated_at, "
                "white_player_id, black_player_id, "
                "game_sessions!inner(id, status, created_at, game_type)"
            )
            .order("updated_at", desc=True)
            .limit(limit)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return []
        raise

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    summaries: list[dict[str, Any]] = []
    for row in response.data or []:
        session = row.get("game_sessions") or {}
        if isinstance(session, list):
            session = session[0] if session else {}
        white = player_map.get(row["white_player_id"])
        black = player_map.get(row["black_player_id"])
        if not white or not black:
            continue
        move_count = _move_count(row["session_id"])
        summaries.append(
            {
                "session_id": row["session_id"],
                "status": row["status"],
                "white_player": players_service.public_player(white),
                "black_player": players_service.public_player(black),
                "turn": row["turn"],
                "move_count": move_count,
                "winner_id": row.get("winner_id"),
                "result": row.get("result"),
                "created_at": session.get("created_at", row["updated_at"]),
                "updated_at": row["updated_at"],
            }
        )
    return summaries


def get_game(session_id: str, viewer_slug: str | None = None) -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("chess_games")
            .select(
                "*, game_sessions!inner(id, status, created_at, game_type, finished_at)"
            )
            .eq("session_id", session_id)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return None
        raise
    rows = response.data or []
    if not rows:
        return None
    row = rows[0]
    session = row.get("game_sessions") or {}
    if isinstance(session, list):
        session = session[0] if session else {}

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    white = player_map.get(row["white_player_id"])
    black = player_map.get(row["black_player_id"])
    if not white or not black:
        return None

    moves = _list_moves(session_id, player_map)
    over = chess_logic.game_over_info(row["fen"])
    your_color = None
    is_your_turn = False
    if viewer_slug:
        if white["slug"] == viewer_slug:
            your_color = "w"
        elif black["slug"] == viewer_slug:
            your_color = "b"
        is_your_turn = your_color == row["turn"] and row["status"] == "active"

    return {
        "session_id": row["session_id"],
        "status": row["status"],
        "fen": row["fen"],
        "pgn": row["pgn"],
        "turn": row["turn"],
        "white_player": players_service.public_player(white),
        "black_player": players_service.public_player(black),
        "move_count": len(moves),
        "moves": moves,
        "winner_id": row.get("winner_id"),
        "result": row.get("result"),
        "created_at": session.get("created_at", row["updated_at"]),
        "updated_at": row["updated_at"],
        "is_game_over": over["is_game_over"] or row["status"] == "finished",
        "is_your_turn": is_your_turn,
        "your_color": your_color,
    }


def create_game(requester_slug: str) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")

    requester = players_service.get_player_by_slug(requester_slug)
    if not requester:
        raise ValueError("Unknown player")

    opponent_slug = "anisha" if requester_slug == "ansh" else "ansh"
    opponent = players_service.get_player_by_slug(opponent_slug)
    if not opponent:
        raise ValueError("Opponent not found")

    white, black = _pick_colors(requester, opponent)
    supabase = get_supabase_client()
    now = datetime.now(timezone.utc).isoformat()

    session_resp = (
        supabase.table("game_sessions")
        .insert({"game_type": "chess", "status": "active"})
        .execute()
    )
    session_id = session_resp.data[0]["id"]

    supabase.table("chess_games").insert(
        {
            "session_id": session_id,
            "fen": STARTING_FEN,
            "pgn": "",
            "white_player_id": white["id"],
            "black_player_id": black["id"],
            "status": "active",
            "turn": "w",
            "updated_at": now,
        }
    ).execute()

    game = get_game(session_id, requester_slug)
    if not game:
        raise RuntimeError("Failed to create game")
    return game


def make_move(session_id: str, player_slug: str, from_square: str, to_square: str, promotion: str | None) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Game is already finished")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    expected_color = game["turn"]
    if expected_color == "w" and game["white_player_id"] != player["id"]:
        raise ValueError("Not your turn")
    if expected_color == "b" and game["black_player_id"] != player["id"]:
        raise ValueError("Not your turn")

    state = chess_logic.apply_move(game["fen"], from_square, to_square, promotion)
    move_number = _move_count(session_id) + 1
    now = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()

    supabase.table("chess_moves").insert(
        {
            "session_id": session_id,
            "move_number": move_number,
            "player_id": player["id"],
            "san": state["san"],
            "fen_after": state["fen"],
        }
    ).execute()

    update: dict[str, Any] = {
        "fen": state["fen"],
        "pgn": state["pgn"],
        "turn": state["turn"],
        "updated_at": now,
    }

    if state["is_game_over"]:
        update["status"] = "finished"
        update["result"] = state["result"]
        winner_id = _winner_from_result(state["result"], game)
        update["winner_id"] = winner_id
        supabase.table("game_sessions").update(
            {"status": "finished", "finished_at": now}
        ).eq("id", session_id).execute()
        stats_service.record_game_result(
            white_id=game["white_player_id"],
            black_id=game["black_player_id"],
            result=state["result"] or "1/2-1/2",
            move_count=move_number,
        )
    else:
        stats_service.increment_moves(player["id"], 1)

    supabase.table("chess_games").update(update).eq("session_id", session_id).execute()

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


def undo_move(session_id: str, player_slug: str) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Cannot undo in a finished game")

    moves = _list_moves_raw(session_id)
    if not moves:
        raise ValueError("No moves to undo")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    state = chess_logic.undo_last_move(game["pgn"])
    supabase = get_supabase_client()
    last_move = moves[-1]

    supabase.table("chess_moves").delete().eq("id", last_move["id"]).execute()
    supabase.table("chess_games").update(
        {
            "fen": state["fen"],
            "pgn": state["pgn"],
            "turn": state["turn"],
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }
    ).eq("session_id", session_id).execute()

    stats_service.increment_takebacks(player["id"], 1)

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


def resign_game(session_id: str, player_slug: str) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Game is already finished")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    if player["id"] == game["white_player_id"]:
        result = "0-1"
        winner_id = game["black_player_id"]
    elif player["id"] == game["black_player_id"]:
        result = "1-0"
        winner_id = game["white_player_id"]
    else:
        raise ValueError("You are not in this game")

    now = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()
    supabase.table("chess_games").update(
        {
            "status": "finished",
            "result": result,
            "winner_id": winner_id,
            "updated_at": now,
        }
    ).eq("session_id", session_id).execute()
    supabase.table("game_sessions").update(
        {"status": "finished", "finished_at": now}
    ).eq("id", session_id).execute()

    stats_service.record_game_result(
        white_id=game["white_player_id"],
        black_id=game["black_player_id"],
        result=result,
        move_count=_move_count(session_id),
    )

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


def _pick_colors(requester: dict, opponent: dict) -> tuple[dict, dict]:
    last = _last_finished_game()
    if not last:
        return requester, opponent
    if last.get("winner_id") == requester["id"]:
        return opponent, requester
    return requester, opponent


def _last_finished_game() -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    supabase = get_supabase_client()
    response = (
        supabase.table("chess_games")
        .select("winner_id, white_player_id, black_player_id, updated_at")
        .eq("status", "finished")
        .order("updated_at", desc=True)
        .limit(1)
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else None


def _get_raw_game(session_id: str) -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    supabase = get_supabase_client()
    response = (
        supabase.table("chess_games").select("*").eq("session_id", session_id).limit(1).execute()
    )
    rows = response.data or []
    return rows[0] if rows else None


def _move_count(session_id: str) -> int:
    return len(_list_moves_raw(session_id))


def _list_moves_raw(session_id: str) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    response = (
        supabase.table("chess_moves")
        .select("*")
        .eq("session_id", session_id)
        .order("move_number")
        .execute()
    )
    return response.data or []


def _list_moves(session_id: str, player_map: dict[str, dict]) -> list[dict[str, Any]]:
    records = []
    for row in _list_moves_raw(session_id):
        player = player_map.get(row["player_id"], {})
        records.append(
            {
                "id": row["id"],
                "move_number": row["move_number"],
                "player_id": row["player_id"],
                "player_slug": player.get("slug", ""),
                "player_name": player.get("display_name", ""),
                "san": row["san"],
                "fen_after": row["fen_after"],
                "created_at": row["created_at"],
            }
        )
    return records


def _winner_from_result(result: str | None, game: dict[str, Any]) -> str | None:
    if result == "1-0":
        return game["white_player_id"]
    if result == "0-1":
        return game["black_player_id"]
    return None
