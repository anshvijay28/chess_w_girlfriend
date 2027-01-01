from __future__ import annotations

import time
from datetime import datetime, timezone
from typing import Any

import tango_logic
from services import players as players_service
from services import stats as stats_service
from supabase_connection import (
    get_supabase_client,
    is_missing_column_error,
    is_missing_table_error,
    is_supabase_configured,
)

COUNTDOWN_MS = 4000
SETTLEMENT_MS = 2500
ONLINE_WINDOW_SECS = 12.0
LAST_SEEN_REFRESH_SECS = 3.0

ACTIVE_STATUSES = ("waiting", "countdown", "active", "settling")
STEADY_ETAG_STATUSES = ("waiting", "active", "finished", "abandoned")
VALID_DIFFICULTIES = ("easy", "medium", "hard")
VALID_MODES = ("versus", "solo")


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def server_time_ms() -> int:
    return int(time.time() * 1000)


def list_matches(viewer_slug: str, limit: int = 30) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    viewer = players_service.get_player_by_slug(viewer_slug)
    if not viewer:
        return []

    supabase = get_supabase_client()
    try:
        response = (
            supabase.table("tango_games")
            .select("*, game_sessions!tango_games_session_id_fkey!inner(id, created_at, finished_at)")
            .order("updated_at", desc=True)
            .limit(limit)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return []
        raise

    rows = response.data or []
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    now_dt = _now_utc()

    active_items: list[dict[str, Any]] = []
    past_items: list[dict[str, Any]] = []

    for row in rows:
        # Hide other player's private solo practice sessions
        if row.get("mode") == "solo" and row.get("player1_id") != viewer["id"]:
            continue

        row = _maybe_settle_row(row, now_dt)
        session = row.get("game_sessions") or {}
        if isinstance(session, list):
            session = session[0] if session else {}

        p1 = player_map.get(row["player1_id"])
        if not p1:
            continue
        p2 = player_map.get(row["player2_id"]) if row.get("player2_id") else None
        winner = player_map.get(row["winner_id"]) if row.get("winner_id") else None

        summary = {
            "session_id": row["session_id"],
            "title": row.get("title"),
            "mode": row.get("mode", "versus"),
            "difficulty": row.get("difficulty", "medium"),
            "status": row["status"],
            "created_at": session.get("created_at") or row.get("updated_at") or now_dt.isoformat(),
            "finished_at": row.get("finished_at") or session.get("finished_at"),
            "winner_id": row.get("winner_id"),
            "winner_slug": winner["slug"] if winner else None,
            "result": row.get("result"),
            "margin_ms": row.get("margin_ms"),
            "p1_slug": p1["slug"],
            "p1_name": p1["display_name"],
            "p1_elapsed_ms": row.get("p1_elapsed_ms"),
            "p2_slug": p2["slug"] if p2 else None,
            "p2_name": p2["display_name"] if p2 else None,
            "p2_elapsed_ms": row.get("p2_elapsed_ms"),
        }
        if row["status"] in ACTIVE_STATUSES:
            active_items.append(summary)
        else:
            past_items.append(summary)

    return active_items + past_items


def create_match(
    requester_slug: str,
    *,
    mode: str = "versus",
    difficulty: str = "medium",
    title: str | None = None,
) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    if mode not in VALID_MODES:
        raise ValueError("Invalid mode")
    if difficulty not in VALID_DIFFICULTIES:
        raise ValueError("Invalid difficulty")

    requester = players_service.get_player_by_slug(requester_slug)
    if not requester:
        raise ValueError("Unknown player")

    opponent: dict[str, Any] | None = None
    if mode == "versus":
        opponent_slug = "anisha" if requester_slug == "ansh" else "ansh"
        opponent = players_service.get_player_by_slug(opponent_slug)
        if not opponent:
            raise ValueError("Opponent not found")

    puzzle, solution = tango_logic.generate_puzzle(difficulty=difficulty)
    seed_val = str(puzzle.get("meta", {}).get("seed", "")) or None
    clean_title = (title or "").strip() or None

    supabase = get_supabase_client()
    now_dt = _now_utc()
    now_iso = now_dt.isoformat()

    session_resp = (
        supabase.table("game_sessions")
        .insert({"game_type": "tango", "status": "active"})
        .execute()
    )
    session_id = session_resp.data[0]["id"]

    is_solo = mode == "solo"
    row: dict[str, Any] = {
        "session_id": session_id,
        "title": clean_title,
        "mode": mode,
        "difficulty": difficulty,
        "status": "active" if is_solo else "waiting",
        "version": 1,
        "seed": seed_val,
        "puzzle": puzzle,
        "solution": solution,
        "player1_id": requester["id"],
        "player2_id": None if is_solo else opponent["id"],  # type: ignore[index]
        "countdown_ms": COUNTDOWN_MS,
        "starts_at": now_iso if is_solo else None,
        "actual_started_at": now_iso if is_solo else None,
        "p1_ready": is_solo,
        "p1_ready_at": now_iso if is_solo else None,
        "p1_last_seen_at": now_iso,
        "p1_board_fetched_at": now_iso if is_solo else None,
        "updated_at": now_iso,
    }

    try:
        inserted = supabase.table("tango_games").insert(row).execute()
    except Exception as exc:
        supabase.table("game_sessions").delete().eq("id", session_id).execute()
        if is_missing_table_error(exc) or is_missing_column_error(exc):
            raise RuntimeError(
                "Database schema needs updating: run the Tango section in scripts/supabase_migration.sql in Supabase SQL Editor."
            ) from exc
        raise

    created_row = (inserted.data or [row])[0]
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    return _serialize_match_detail(
        created_row, requester_slug, player_map, _dt_to_ms(now_dt) or server_time_ms()
    )


def get_match(session_id: str, viewer_slug: str) -> dict[str, Any] | None:
    row = _get_raw_match(session_id)
    if not row:
        return None

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    viewer_id, is_p1 = _resolve_participant(row, viewer_slug, player_map)
    now_dt = _now_utc()

    row = _maybe_settle_row(row, now_dt)
    row = _touch_last_seen(row, is_p1, now_dt)

    return _serialize_match_detail(
        row, viewer_slug, player_map, _dt_to_ms(now_dt) or server_time_ms()
    )


def get_match_state(
    session_id: str,
    viewer_slug: str,
    *,
    since_version: int | None = None,
) -> tuple[dict[str, Any] | None, bool]:
    row = _get_raw_match(session_id)
    if not row:
        return None, False

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    _, is_p1 = _resolve_participant(row, viewer_slug, player_map)
    now_dt = _now_utc()

    row = _maybe_settle_row(row, now_dt)
    row = _touch_last_seen(row, is_p1, now_dt)

    current_version = int(row.get("version") or 1)
    if (
        since_version is not None
        and since_version == current_version
        and row["status"] in STEADY_ETAG_STATUSES
    ):
        return {"version": current_version}, True

    state = _serialize_match_state(
        row, viewer_slug, player_map, _dt_to_ms(now_dt) or server_time_ms()
    )
    return state, False


def set_ready(session_id: str, player_slug: str, ready: bool) -> dict[str, Any]:
    player = _require_player(player_slug)
    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_set_ready",
        {
            "p_session_id": session_id,
            "p_player_id": player["id"],
            "p_ready": ready,
            "p_countdown_ms": COUNTDOWN_MS,
        },
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)
    _raise_for_rpc_error(payload)

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    return _serialize_match_detail(
        payload["match"],
        player_slug,
        player_map,
        int(payload.get("server_now_ms") or server_time_ms()),
    )


def reveal_board(session_id: str, player_slug: str) -> dict[str, Any]:
    player = _require_player(player_slug)
    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_reveal_board",
        {
            "p_session_id": session_id,
            "p_player_id": player["id"],
        },
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)
    _raise_for_rpc_error(payload)

    match_row = payload["match"]
    revealed = bool(payload.get("revealed"))
    srv_ms = int(payload.get("server_now_ms") or server_time_ms())
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    state = _serialize_match_state(match_row, player_slug, player_map, srv_ms)

    return {
        "revealed": revealed,
        "retry_after_ms": payload.get("retry_after_ms"),
        "server_now_ms": srv_ms,
        "board_fetched_at_ms": payload.get("board_fetched_at_ms"),
        "puzzle": match_row["puzzle"] if revealed else None,
        "match": state,
    }


def update_progress(session_id: str, player_slug: str, filled_count: int) -> None:
    if filled_count < 0 or filled_count > 36:
        raise ValueError("filled_count must be between 0 and 36")
    row = _get_raw_match(session_id)
    if not row:
        raise LookupError("Match not found")

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    _, is_p1 = _resolve_participant(row, player_slug, player_map)
    if row["status"] not in ("active", "settling"):
        return

    finished_col = "p1_finished_at" if is_p1 else "p2_finished_at"
    if row.get(finished_col) is not None:
        return

    count_col = "p1_filled_count" if is_p1 else "p2_filled_count"
    seen_col = "p1_last_seen_at" if is_p1 else "p2_last_seen_at"
    now_iso = _now_utc().isoformat()
    changed = int(row.get(count_col) or 0) != filled_count

    patch: dict[str, Any] = {
        count_col: filled_count,
        seen_col: now_iso,
        "updated_at": now_iso,
    }
    if changed:
        patch["version"] = int(row.get("version") or 1) + 1

    supabase = get_supabase_client()
    supabase.table("tango_games").update(patch).eq("session_id", session_id).in_(
        "status", ["active", "settling"]
    ).execute()


def submit_solution(
    session_id: str,
    player_slug: str,
    grid: str,
    client_elapsed_ms: int | None = None,
) -> dict[str, Any]:
    if len(grid) != 36 or any(ch not in ("S", "M") for ch in grid):
        raise ValueError("Grid must be 36 characters of 'S' and 'M'.")

    player = _require_player(player_slug)
    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_submit_solution",
        {
            "p_session_id": session_id,
            "p_player_id": player["id"],
            "p_grid": grid,
            "p_client_elapsed_ms": client_elapsed_ms,
            "p_settlement_ms": SETTLEMENT_MS,
        },
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)

    if not payload.get("ok"):
        err = payload.get("error")
        if err == "invalid_solution":
            raw = _get_raw_match(session_id)
            if raw:
                puzzle = raw.get("puzzle") or {}
                givens = puzzle.get("givens", "." * 36)
                edges = puzzle.get("edges", [])
                ok, reason = tango_logic.validate_submission(
                    grid, givens, raw.get("solution", "")
                )
                if not ok and reason:
                    violations = tango_logic.check_board_rules(grid, givens, edges)
                    detail = violations[0] if violations else reason
                    raise ValueError(detail)
            raise ValueError("Submitted board does not satisfy all Tango rules.")
        _raise_for_rpc_error(payload)

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    return _serialize_match_detail(
        payload["match"],
        player_slug,
        player_map,
        int(payload.get("server_now_ms") or server_time_ms()),
    )


def settle_match(session_id: str, player_slug: str) -> dict[str, Any]:
    row = _get_raw_match(session_id)
    if not row:
        raise LookupError("Match not found")
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    _resolve_participant(row, player_slug, player_map)

    supabase = get_supabase_client()
    resp = supabase.rpc("rpc_tango_try_settle", {"p_session_id": session_id}).execute()
    payload = _unwrap_rpc_payload(resp.data)
    _raise_for_rpc_error(payload)

    return _serialize_match_detail(
        payload["match"],
        player_slug,
        player_map,
        int(payload.get("server_now_ms") or server_time_ms()),
    )


def forfeit_match(session_id: str, player_slug: str) -> dict[str, Any]:
    player = _require_player(player_slug)
    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_forfeit",
        {"p_session_id": session_id, "p_player_id": player["id"]},
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)
    _raise_for_rpc_error(payload)

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    return _serialize_match_detail(
        payload["match"],
        player_slug,
        player_map,
        int(payload.get("server_now_ms") or server_time_ms()),
    )


def create_rematch(session_id: str, player_slug: str) -> str:
    row = _get_raw_match(session_id)
    if not row:
        raise LookupError("Match not found")
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    _resolve_participant(row, player_slug, player_map)

    if row.get("rematch_session_id"):
        return str(row["rematch_session_id"])

    new_match = create_match(
        player_slug,
        mode=row.get("mode", "versus"),
        difficulty=row.get("difficulty", "medium"),
        title=None,
    )
    new_session_id = new_match["session_id"]

    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_link_rematch",
        {"p_session_id": session_id, "p_new_session_id": new_session_id},
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)
    _raise_for_rpc_error(payload)

    if not payload.get("linked"):
        # Another concurrent rematch request won the lock; delete our unused candidate session.
        supabase.table("game_sessions").delete().eq("id", new_session_id).execute()

    return str(payload["rematch_session_id"])


def get_stats() -> dict[str, Any]:
    active_match_id: str | None = None
    active_match_status: str | None = None

    if is_supabase_configured():
        supabase = get_supabase_client()
        try:
            resp = (
                supabase.table("tango_games")
                .select("session_id, status, settle_at")
                .eq("mode", "versus")
                .in_("status", list(ACTIVE_STATUSES))
                .order("updated_at", desc=True)
                .limit(1)
                .execute()
            )
            rows = resp.data or []
            if rows:
                top = rows[0]
                if top["status"] == "settling":
                    now_dt = _now_utc()
                    settled = _maybe_settle_row(top, now_dt)
                    if settled["status"] in ACTIVE_STATUSES:
                        active_match_id = settled["session_id"]
                        active_match_status = settled["status"]
                else:
                    active_match_id = top["session_id"]
                    active_match_status = top["status"]
        except Exception as exc:
            if not is_missing_table_error(exc):
                raise

    return stats_service.get_tango_head_to_head(
        active_match_id=active_match_id,
        active_match_status=active_match_status,
    )


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _require_player(player_slug: str) -> dict[str, Any]:
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")
    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")
    return player


def _get_raw_match(session_id: str) -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    supabase = get_supabase_client()
    try:
        resp = (
            supabase.table("tango_games")
            .select("*")
            .eq("session_id", session_id)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return None
        raise
    rows = resp.data or []
    return rows[0] if rows else None


def _resolve_participant(
    row: dict[str, Any],
    viewer_slug: str,
    player_map: dict[str, dict[str, Any]],
) -> tuple[str, bool]:
    p1 = player_map.get(row["player1_id"])
    p2 = player_map.get(row["player2_id"]) if row.get("player2_id") else None
    if p1 and p1["slug"] == viewer_slug:
        return p1["id"], True
    if p2 and p2["slug"] == viewer_slug:
        return p2["id"], False
    raise PermissionError("You are not a participant in this match.")


def _maybe_settle_row(row: dict[str, Any], now_dt: datetime) -> dict[str, Any]:
    if row.get("status") != "settling":
        return row
    settle_raw = row.get("settle_at")
    if not settle_raw:
        return row
    settle_dt = _parse_iso(settle_raw)
    if now_dt < settle_dt:
        return row
    supabase = get_supabase_client()
    resp = supabase.rpc(
        "rpc_tango_try_settle", {"p_session_id": row["session_id"]}
    ).execute()
    payload = _unwrap_rpc_payload(resp.data)
    if payload.get("ok") and payload.get("match"):
        merged = {**row, **payload["match"]}
        return merged
    return row


def _touch_last_seen(
    row: dict[str, Any], is_p1: bool, now_dt: datetime
) -> dict[str, Any]:
    if row["status"] not in ACTIVE_STATUSES:
        return row
    seen_col = "p1_last_seen_at" if is_p1 else "p2_last_seen_at"
    prev_raw = row.get(seen_col)
    was_online = _is_online(prev_raw, now_dt)

    if prev_raw:
        elapsed = (now_dt - _parse_iso(prev_raw)).total_seconds()
        if elapsed < LAST_SEEN_REFRESH_SECS:
            return row

    now_iso = now_dt.isoformat()
    patch: dict[str, Any] = {seen_col: now_iso}
    new_version = int(row.get("version") or 1)
    if not was_online:
        new_version += 1
        patch["version"] = new_version
        patch["updated_at"] = now_iso

    supabase = get_supabase_client()
    supabase.table("tango_games").update(patch).eq(
        "session_id", row["session_id"]
    ).execute()
    return {**row, **patch}


def _unwrap_rpc_payload(data: Any) -> dict[str, Any]:
    if isinstance(data, list):
        return data[0] if data else {}
    if isinstance(data, dict):
        return data
    return {}


def _raise_for_rpc_error(payload: dict[str, Any]) -> None:
    if payload.get("ok"):
        return
    err = payload.get("error") or "unknown_error"
    if err == "not_found":
        raise LookupError("Match not found")
    if err == "forbidden":
        raise PermissionError("You are not a participant in this match.")
    if err == "not_started":
        raise ValueError("Match has not started yet.")
    if err == "not_active":
        raise ValueError("Match is not active.")
    if err == "abandoned":
        raise ValueError("Match was abandoned.")
    if err == "already_forfeited":
        raise ValueError("You already forfeited or revealed the solution for this match.")
    raise ValueError(f"Match action failed: {err}")


def _parse_iso(ts: str | datetime) -> datetime:
    if isinstance(ts, datetime):
        return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _dt_to_ms(ts: str | datetime | None) -> int | None:
    if ts is None:
        return None
    dt = _parse_iso(ts)
    return int(round(dt.timestamp() * 1000))


def _is_online(ts: str | datetime | None, now_dt: datetime) -> bool:
    if not ts:
        return False
    return (now_dt - _parse_iso(ts)).total_seconds() <= ONLINE_WINDOW_SECS


def _serialize_player_state(
    row: dict[str, Any],
    is_p1: bool,
    player_row: dict[str, Any],
    now_dt: datetime,
) -> dict[str, Any]:
    prefix = "p1" if is_p1 else "p2"
    forfeited = bool(row.get(f"{prefix}_forfeited"))
    finished = (row.get(f"{prefix}_finished_at") is not None) and not forfeited
    return {
        "player": players_service.public_player(player_row),
        "ready": bool(row.get(f"{prefix}_ready")),
        "online": _is_online(row.get(f"{prefix}_last_seen_at"), now_dt),
        "filled_count": int(row.get(f"{prefix}_filled_count") or 0),
        "finished": finished,
        "forfeited": forfeited,
        "elapsed_ms": row.get(f"{prefix}_elapsed_ms"),
        "timing_source": row.get(f"{prefix}_timing_source"),
    }


def _serialize_match_state(
    row: dict[str, Any],
    viewer_slug: str,
    player_map: dict[str, dict[str, Any]],
    server_now_ms: int,
) -> dict[str, Any]:
    now_dt = datetime.fromtimestamp(server_now_ms / 1000.0, tz=timezone.utc)
    p1 = player_map[row["player1_id"]]
    p2 = player_map.get(row["player2_id"]) if row.get("player2_id") else None

    viewer_is_p1 = p1["slug"] == viewer_slug
    p1_state = _serialize_player_state(row, True, p1, now_dt)
    p2_state = _serialize_player_state(row, False, p2, now_dt) if p2 else None

    you_state = p1_state if viewer_is_p1 else p2_state
    opp_state = p2_state if viewer_is_p1 else p1_state
    fetched_col = "p1_board_fetched_at" if viewer_is_p1 else "p2_board_fetched_at"

    return {
        "session_id": row["session_id"],
        "title": row.get("title"),
        "mode": row.get("mode", "versus"),
        "difficulty": row.get("difficulty", "medium"),
        "status": row["status"],
        "version": int(row.get("version") or 1),
        "server_now_ms": server_now_ms,
        "starts_at_ms": _dt_to_ms(row.get("starts_at")),
        "settle_at_ms": _dt_to_ms(row.get("settle_at")),
        "your_board_fetched_at_ms": _dt_to_ms(row.get(fetched_col)),
        "you": you_state,
        "opponent": opp_state,
        "winner_id": row.get("winner_id"),
        "result": row.get("result"),
        "margin_ms": row.get("margin_ms"),
        "rematch_session_id": row.get("rematch_session_id"),
    }


def _serialize_match_detail(
    row: dict[str, Any],
    viewer_slug: str,
    player_map: dict[str, dict[str, Any]],
    server_now_ms: int,
) -> dict[str, Any]:
    state = _serialize_match_state(row, viewer_slug, player_map, server_now_ms)
    status = row["status"]
    started = row.get("actual_started_at") is not None
    you = state["you"] or {}

    show_puzzle = status in ("active", "settling", "finished") or (
        status == "abandoned" and started
    )
    show_solution = (
        status == "finished"
        or (status == "abandoned" and started)
        or bool(you.get("finished"))
        or bool(you.get("forfeited"))
    )

    return {
        **state,
        "puzzle": row.get("puzzle") if show_puzzle else None,
        "solution": row.get("solution") if show_solution else None,
    }
