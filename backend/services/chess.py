from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import chess_logic
from services import players as players_service
from services import stats as stats_service
from supabase_connection import (
    get_supabase_client,
    is_missing_column_error,
    is_missing_table_error,
    is_supabase_configured,
)

STARTING_FEN = chess_logic.STARTING_FEN

TIME_CONTROLS: dict[str, tuple[int | None, int | None]] = {
    "none": (None, None),
    "10+0": (10 * 60 * 1000, 0),
    "5+0": (5 * 60 * 1000, 0),
    "3+0": (3 * 60 * 1000, 0),
    "3+2": (3 * 60 * 1000, 2 * 1000),
    "10+5": (10 * 60 * 1000, 5 * 1000),
}


def list_games(limit: int = 20) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("chess_games")
            .select("*, game_sessions!inner(id, status, created_at, game_type)")
            .order("updated_at", desc=True)
            .limit(limit)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return []
        raise

    rows = response.data or []
    session_ids = [row["session_id"] for row in rows]
    move_counts = _move_counts_by_session(session_ids)
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    now = datetime.now(timezone.utc)
    summaries: list[dict[str, Any]] = []
    for row in rows:
        session = row.get("game_sessions") or {}
        if isinstance(session, list):
            session = session[0] if session else {}
        white = player_map.get(row["white_player_id"])
        black = player_map.get(row["black_player_id"])
        if not white or not black:
            continue
        white_ms, black_ms, _ = _live_clock_ms(row, now)
        starting_fen = row.get("starting_fen") or STARTING_FEN
        is_chess960 = bool(row.get("is_chess960"))
        paused_by_row = (
            player_map.get(row["clock_paused_by"]) if row.get("clock_paused_by") else None
        )
        summaries.append(
            {
                "session_id": row["session_id"],
                "title": row.get("title"),
                "status": row["status"],
                "white_player": players_service.public_player(white),
                "black_player": players_service.public_player(black),
                "turn": row["turn"],
                "move_count": move_counts.get(row["session_id"], 0),
                "winner_id": row.get("winner_id"),
                "result": row.get("result"),
                "is_chess960": is_chess960,
                "has_custom_setup": starting_fen != STARTING_FEN,
                "time_control": row.get("time_control"),
                "initial_time_ms": row.get("initial_time_ms"),
                "increment_ms": row.get("increment_ms"),
                "white_time_ms": white_ms,
                "black_time_ms": black_ms,
                "turn_started_at": row.get("turn_started_at"),
                "clock_paused": bool(row.get("clock_paused")),
                "clock_paused_by": (
                    players_service.public_player(paused_by_row) if paused_by_row else None
                ),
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

    now = datetime.now(timezone.utc)
    white_ms, black_ms, timed_out = _live_clock_ms(row, now)
    if timed_out and row["status"] == "active":
        updated = _finish_on_timeout(row, now, white_ms, black_ms)
        if updated:
            row = {**row, **updated}
            white_ms = row.get("white_time_ms")
            black_ms = row.get("black_time_ms")

    starting_fen = row.get("starting_fen") or STARTING_FEN
    is_chess960 = bool(row.get("is_chess960"))
    moves = _list_moves(session_id, player_map)
    over = chess_logic.game_over_info(
        row["fen"],
        sans=[m["san"] for m in moves],
        starting_fen=starting_fen,
        is_chess960=is_chess960,
    )
    your_color = None
    is_your_turn = False
    is_creator = False
    if viewer_slug:
        viewer_id = None
        if white["slug"] == viewer_slug:
            your_color = "w"
            viewer_id = white["id"]
        elif black["slug"] == viewer_slug:
            your_color = "b"
            viewer_id = black["id"]
        is_your_turn = your_color == row["turn"] and row["status"] == "active"
        creator_id = row.get("creator_id")
        # Legacy games without creator_id fall back to white player
        is_creator = bool(viewer_id and (creator_id == viewer_id or (creator_id is None and your_color == "w")))

    paused_by_row = (
        player_map.get(row["clock_paused_by"]) if row.get("clock_paused_by") else None
    )

    return {
        "session_id": row["session_id"],
        "title": row.get("title"),
        "status": row["status"],
        "starting_fen": starting_fen,
        "is_chess960": is_chess960,
        "has_custom_setup": starting_fen != STARTING_FEN,
        "fen": row["fen"],
        "pgn": row["pgn"],
        "turn": row["turn"],
        "white_player": players_service.public_player(white),
        "black_player": players_service.public_player(black),
        "move_count": len(moves),
        "moves": moves,
        "winner_id": row.get("winner_id"),
        "result": row.get("result"),
        "time_control": row.get("time_control"),
        "initial_time_ms": row.get("initial_time_ms"),
        "increment_ms": row.get("increment_ms"),
        "white_time_ms": white_ms,
        "black_time_ms": black_ms,
        "turn_started_at": row.get("turn_started_at"),
        "clock_paused": bool(row.get("clock_paused")),
        "clock_paused_by": (
            players_service.public_player(paused_by_row) if paused_by_row else None
        ),
        "created_at": session.get("created_at", row["updated_at"]),
        "updated_at": row["updated_at"],
        "is_game_over": over["is_game_over"] or row["status"] == "finished",
        "is_your_turn": is_your_turn,
        "your_color": your_color,
        "is_creator": is_creator,
        "server_now": now.isoformat(),
    }


def create_game(
    requester_slug: str,
    *,
    title: str | None = None,
    color: str = "auto",
    time_control: str = "none",
    starting_fen: str | None = None,
    is_chess960: bool = False,
) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")

    requester = players_service.get_player_by_slug(requester_slug)
    if not requester:
        raise ValueError("Unknown player")

    opponent_slug = "anisha" if requester_slug == "ansh" else "ansh"
    opponent = players_service.get_player_by_slug(opponent_slug)
    if not opponent:
        raise ValueError("Opponent not found")

    if time_control not in TIME_CONTROLS:
        raise ValueError("Invalid time control")

    if color == "w":
        white, black = requester, opponent
    elif color == "b":
        white, black = opponent, requester
    else:
        white, black = _pick_colors(requester, opponent)

    if starting_fen:
        initial_fen = chess_logic.normalize_starting_fen(
            starting_fen, is_chess960=is_chess960
        )
    elif is_chess960:
        initial_fen = chess_logic.generate_fischer_random_fen()
    else:
        initial_fen = STARTING_FEN

    clean_title = (title or "").strip() or None
    initial_ms, increment_ms = TIME_CONTROLS[time_control]
    stored_tc = None if time_control == "none" else time_control

    supabase = get_supabase_client()
    now = datetime.now(timezone.utc).isoformat()

    session_resp = (
        supabase.table("game_sessions")
        .insert({"game_type": "chess", "status": "active"})
        .execute()
    )
    session_id = session_resp.data[0]["id"]

    game_row: dict[str, Any] = {
        "session_id": session_id,
        "title": clean_title,
        "starting_fen": initial_fen,
        "is_chess960": is_chess960,
        "creator_id": requester["id"],
        "fen": initial_fen,
        "pgn": "",
        "white_player_id": white["id"],
        "black_player_id": black["id"],
        "status": "active",
        "turn": "w",
        "time_control": stored_tc,
        "initial_time_ms": initial_ms,
        "increment_ms": increment_ms,
        "white_time_ms": initial_ms,
        "black_time_ms": initial_ms,
        "turn_started_at": None,
        "updated_at": now,
    }

    try:
        supabase.table("chess_games").insert(game_row).execute()
    except Exception as exc:
        # Roll back the empty session row if the game insert failed
        supabase.table("game_sessions").delete().eq("id", session_id).execute()
        if is_missing_column_error(exc):
            raise RuntimeError(
                "Database schema needs updating — run the ALTER TABLE lines in scripts/supabase_migration.sql in Supabase SQL Editor."
            ) from exc
        raise

    game = get_game(session_id, requester_slug)
    if not game:
        raise RuntimeError("Failed to create game")
    return game


def update_game_setup(
    session_id: str,
    player_slug: str,
    *,
    starting_fen: str,
    is_chess960: bool = False,
) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Game is already finished")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    creator_id = game.get("creator_id")
    if creator_id and creator_id != player["id"]:
        raise PermissionError("Only the game creator can edit starting pieces.")
    if not creator_id and game["white_player_id"] != player["id"]:
        raise PermissionError("Only the game creator can edit starting pieces.")

    if _move_count(session_id) > 0:
        raise ValueError("Cannot edit pieces after the first move has been played.")

    normalized_fen = chess_logic.normalize_starting_fen(
        starting_fen, is_chess960=is_chess960
    )
    now = datetime.now(timezone.utc).isoformat()
    supabase = get_supabase_client()
    resp = (
        supabase.table("chess_games")
        .update(
            {
                "starting_fen": normalized_fen,
                "is_chess960": is_chess960,
                "fen": normalized_fen,
                "pgn": "",
                "turn": "w",
                "updated_at": now,
            }
        )
        .eq("session_id", session_id)
        .eq("status", "active")
        .execute()
    )
    if not resp.data:
        raise ValueError("Could not update game setup.")

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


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

    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    is_timed = game.get("initial_time_ms") is not None
    white_ms, black_ms, timed_out = _live_clock_ms(game, now_dt)

    if is_timed and timed_out:
        _finish_on_timeout(game, now_dt, white_ms, black_ms)
        detail = get_game(session_id, player_slug)
        if not detail:
            raise RuntimeError("Failed to load game")
        return detail

    moves = _list_moves_raw(session_id)
    sans = [m["san"] for m in moves]
    starting_fen = game.get("starting_fen") or STARTING_FEN
    is_chess960 = bool(game.get("is_chess960"))
    state = chess_logic.apply_move(
        game["fen"],
        from_square,
        to_square,
        promotion,
        pgn=game.get("pgn", ""),
        sans=sans,
        starting_fen=starting_fen,
        is_chess960=is_chess960,
    )
    move_number = (moves[-1]["move_number"] + 1) if moves else 1
    supabase = get_supabase_client()

    update: dict[str, Any] = {
        "fen": state["fen"],
        "pgn": state["pgn"],
        "turn": state["turn"],
        "updated_at": now,
    }

    if is_timed:
        inc_ms = game.get("increment_ms") or 0
        is_paused = bool(game.get("clock_paused"))
        # Apply increment once clocks are running (turn_started_at set & not paused)
        if not is_paused and game.get("turn_started_at"):
            if expected_color == "w" and white_ms is not None:
                white_ms += inc_ms
            elif expected_color == "b" and black_ms is not None:
                black_ms += inc_ms
        update["white_time_ms"] = white_ms
        update["black_time_ms"] = black_ms
        if state["is_game_over"]:
            update["turn_started_at"] = None
            update["clock_paused"] = False
            update["clock_paused_by"] = None
        elif is_paused:
            # Keep clock frozen until explicitly resumed
            update["turn_started_at"] = None
        else:
            # Clocks start ticking once both sides have played their first move (move_number >= 2)
            update["turn_started_at"] = None if move_number < 2 else now

    if state["is_game_over"]:
        update["status"] = "finished"
        update["result"] = state["result"]
        update["winner_id"] = _winner_from_result(state["result"], game)

    # Optimistic concurrency guard: only commit if board state hasn't changed since read.
    update_resp = (
        supabase.table("chess_games")
        .update(update)
        .eq("session_id", session_id)
        .eq("fen", game["fen"])
        .eq("turn", expected_color)
        .eq("status", "active")
        .execute()
    )
    if not update_resp.data:
        raise ValueError("Board already updated — please try again.")

    supabase.table("chess_moves").insert(
        {
            "session_id": session_id,
            "move_number": move_number,
            "player_id": player["id"],
            "san": state["san"],
            "fen_after": state["fen"],
        }
    ).execute()

    stats_service.increment_moves(player["id"], 1)

    if state["is_game_over"]:
        supabase.table("game_sessions").update(
            {"status": "finished", "finished_at": now}
        ).eq("id", session_id).execute()
        stats_service.record_game_result(
            white_id=game["white_player_id"],
            black_id=game["black_player_id"],
            result=state["result"] or "1/2-1/2",
        )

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

    last_move = moves[-1]
    if last_move["player_id"] != player["id"]:
        raise PermissionError("You can only take back your own last move.")

    sans = [m["san"] for m in moves]
    starting_fen = game.get("starting_fen") or STARTING_FEN
    is_chess960 = bool(game.get("is_chess960"))
    state = chess_logic.undo_last_move(
        game.get("pgn", ""),
        sans=sans,
        starting_fen=starting_fen,
        is_chess960=is_chess960,
    )
    supabase = get_supabase_client()

    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    undo_update: dict[str, Any] = {
        "fen": state["fen"],
        "pgn": state["pgn"],
        "turn": state["turn"],
        "updated_at": now,
    }
    if game.get("initial_time_ms") is not None:
        white_ms, black_ms, _ = _live_clock_ms(game, now_dt)
        remaining_moves = len(moves) - 1
        undo_update["white_time_ms"] = white_ms
        undo_update["black_time_ms"] = black_ms
        undo_update["turn_started_at"] = (
            None
            if game.get("clock_paused") or remaining_moves < 2
            else now
        )

    update_resp = (
        supabase.table("chess_games")
        .update(undo_update)
        .eq("session_id", session_id)
        .eq("fen", game["fen"])
        .eq("status", "active")
        .execute()
    )
    if not update_resp.data:
        raise ValueError("Board already updated — please try again.")

    supabase.table("chess_moves").delete().eq("id", last_move["id"]).execute()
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

    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    supabase = get_supabase_client()
    resign_update: dict[str, Any] = {
        "status": "finished",
        "result": result,
        "winner_id": winner_id,
        "updated_at": now,
    }
    if game.get("initial_time_ms") is not None:
        white_ms, black_ms, _ = _live_clock_ms(game, now_dt)
        resign_update["white_time_ms"] = white_ms
        resign_update["black_time_ms"] = black_ms
        resign_update["turn_started_at"] = None
        resign_update["clock_paused"] = False
        resign_update["clock_paused_by"] = None

    update_resp = (
        supabase.table("chess_games")
        .update(resign_update)
        .eq("session_id", session_id)
        .eq("status", "active")
        .execute()
    )
    if not update_resp.data:
        raise ValueError("Game is already finished")

    supabase.table("game_sessions").update(
        {"status": "finished", "finished_at": now}
    ).eq("id", session_id).execute()

    stats_service.record_game_result(
        white_id=game["white_player_id"],
        black_id=game["black_player_id"],
        result=result,
    )

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


def pause_clock(session_id: str, player_slug: str) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Game is already finished")
    if game.get("initial_time_ms") is None:
        raise ValueError("This game does not have a timer")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")
    if player["id"] not in (game["white_player_id"], game["black_player_id"]):
        raise ValueError("You are not in this game")

    now_dt = datetime.now(timezone.utc)
    white_ms, black_ms, timed_out = _live_clock_ms(game, now_dt)
    if timed_out:
        _finish_on_timeout(game, now_dt, white_ms, black_ms)
        detail = get_game(session_id, player_slug)
        if not detail:
            raise RuntimeError("Failed to load game")
        return detail

    if not game.get("clock_paused"):
        now = now_dt.isoformat()
        supabase = get_supabase_client()
        supabase.table("chess_games").update(
            {
                "white_time_ms": white_ms,
                "black_time_ms": black_ms,
                "turn_started_at": None,
                "clock_paused": True,
                "clock_paused_by": player["id"],
                "updated_at": now,
            }
        ).eq("session_id", session_id).eq("status", "active").execute()

    detail = get_game(session_id, player_slug)
    if not detail:
        raise RuntimeError("Failed to load game")
    return detail


def resume_clock(session_id: str, player_slug: str) -> dict[str, Any]:
    game = _get_raw_game(session_id)
    if not game:
        raise ValueError("Game not found")
    if game["status"] != "active":
        raise ValueError("Game is already finished")
    if game.get("initial_time_ms") is None:
        raise ValueError("This game does not have a timer")

    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")
    if player["id"] not in (game["white_player_id"], game["black_player_id"]):
        raise ValueError("You are not in this game")

    if game.get("clock_paused"):
        now = datetime.now(timezone.utc).isoformat()
        move_count = _move_count(session_id)
        supabase = get_supabase_client()
        supabase.table("chess_games").update(
            {
                "clock_paused": False,
                "clock_paused_by": None,
                "turn_started_at": now if move_count >= 2 else None,
                "updated_at": now,
            }
        ).eq("session_id", session_id).eq("status", "active").execute()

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


def _move_counts_by_session(session_ids: list[str]) -> dict[str, int]:
    if not session_ids or not is_supabase_configured():
        return {}
    supabase = get_supabase_client()
    response = (
        supabase.table("chess_moves")
        .select("session_id")
        .in_("session_id", session_ids)
        .execute()
    )
    counts: dict[str, int] = {}
    for row in response.data or []:
        sid = row["session_id"]
        counts[sid] = counts.get(sid, 0) + 1
    return counts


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


def _parse_iso(ts: str) -> datetime:
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _live_clock_ms(
    row: dict[str, Any], now: datetime
) -> tuple[int | None, int | None, bool]:
    if row.get("initial_time_ms") is None:
        return None, None, False
    white_ms = row.get("white_time_ms")
    black_ms = row.get("black_time_ms")
    if white_ms is None:
        white_ms = row["initial_time_ms"]
    if black_ms is None:
        black_ms = row["initial_time_ms"]

    timed_out = False
    started_raw = row.get("turn_started_at")
    if row.get("status") == "active" and started_raw and not row.get("clock_paused"):
        elapsed_ms = max(0, int((now - _parse_iso(started_raw)).total_seconds() * 1000))
        if row.get("turn") == "w":
            white_ms = max(0, white_ms - elapsed_ms)
            if white_ms == 0:
                timed_out = True
        else:
            black_ms = max(0, black_ms - elapsed_ms)
            if black_ms == 0:
                timed_out = True
    return white_ms, black_ms, timed_out


def _finish_on_timeout(
    row: dict[str, Any],
    now: datetime,
    white_ms: int | None,
    black_ms: int | None,
) -> dict[str, Any] | None:
    if row.get("turn") == "w":
        result = "0-1"
        winner_id = row["black_player_id"]
        white_ms = 0
    else:
        result = "1-0"
        winner_id = row["white_player_id"]
        black_ms = 0

    now_iso = now.isoformat()
    update = {
        "status": "finished",
        "result": result,
        "winner_id": winner_id,
        "white_time_ms": white_ms,
        "black_time_ms": black_ms,
        "turn_started_at": None,
        "clock_paused": False,
        "clock_paused_by": None,
        "updated_at": now_iso,
    }
    supabase = get_supabase_client()
    resp = (
        supabase.table("chess_games")
        .update(update)
        .eq("session_id", row["session_id"])
        .eq("status", "active")
        .execute()
    )
    if not resp.data:
        return None

    supabase.table("game_sessions").update(
        {"status": "finished", "finished_at": now_iso}
    ).eq("id", row["session_id"]).execute()

    stats_service.record_game_result(
        white_id=row["white_player_id"],
        black_id=row["black_player_id"],
        result=result,
    )
    return update


def _winner_from_result(result: str | None, game: dict[str, Any]) -> str | None:
    if result == "1-0":
        return game["white_player_id"]
    if result == "0-1":
        return game["black_player_id"]
    return None
