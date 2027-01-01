from __future__ import annotations

import copy
import sys
import threading
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

import main
import session_auth
from services import players as players_service
from services import stats as stats_service
from services import tango as tango_service


class FakeClock:
    def __init__(self, start: datetime | None = None) -> None:
        self._lock = threading.Lock()
        self._now = start or datetime(2027, 1, 1, 12, 0, 0, tzinfo=timezone.utc)

    def now(self) -> datetime:
        with self._lock:
            return self._now

    def now_ms(self) -> int:
        return int(round(self.now().timestamp() * 1000))

    def advance(self, *, seconds: float = 0.0, milliseconds: int = 0) -> datetime:
        with self._lock:
            self._now = self._now + timedelta(seconds=seconds, milliseconds=milliseconds)
            return self._now


class _FakeResp:
    def __init__(self, data: Any) -> None:
        self.data = data


class _FakeTableQuery:
    def __init__(self, db: "FakeSupabase", table: str) -> None:
        self._db = db
        self._table = table
        self._op = "select"
        self._payload: Any = None
        self._filters: list[tuple[str, str, Any]] = []
        self._order: tuple[str, bool] | None = None
        self._limit: int | None = None
        self._select_cols: str = "*"

    def select(self, cols: str = "*") -> "_FakeTableQuery":
        self._op = "select"
        self._select_cols = cols
        return self

    def insert(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "insert"
        self._payload = payload
        return self

    def update(self, payload: dict[str, Any]) -> "_FakeTableQuery":
        self._op = "update"
        self._payload = payload
        return self

    def delete(self) -> "_FakeTableQuery":
        self._op = "delete"
        return self

    def eq(self, col: str, val: Any) -> "_FakeTableQuery":
        self._filters.append(("eq", col, val))
        return self

    def in_(self, col: str, vals: list[Any]) -> "_FakeTableQuery":
        self._filters.append(("in", col, list(vals)))
        return self

    def order(self, col: str, desc: bool = False) -> "_FakeTableQuery":
        self._order = (col, desc)
        return self

    def limit(self, n: int) -> "_FakeTableQuery":
        self._limit = n
        return self

    def execute(self) -> _FakeResp:
        return self._db._exec_table(self)


class _FakeRpcCall:
    def __init__(self, db: "FakeSupabase", name: str, params: dict[str, Any]) -> None:
        self._db = db
        self._name = name
        self._params = params

    def execute(self) -> _FakeResp:
        return _FakeResp(self._db._exec_rpc(self._name, self._params))


class FakeSupabase:
    """Thread-safe in-memory simulator matching the exact SQL semantics of tango_games RPCs."""

    def __init__(self, clock: FakeClock) -> None:
        self.clock = clock
        self._lock = threading.RLock()
        self.ansh_id = str(uuid.uuid4())
        self.anisha_id = str(uuid.uuid4())
        self.tables: dict[str, list[dict[str, Any]]] = {
            "players": [
                {
                    "id": self.ansh_id,
                    "slug": "ansh",
                    "display_name": "Ansh",
                    "created_at": clock.now().isoformat(),
                },
                {
                    "id": self.anisha_id,
                    "slug": "anisha",
                    "display_name": "Anisha",
                    "created_at": clock.now().isoformat(),
                },
            ],
            "game_sessions": [],
            "tango_games": [],
            "player_stats": [
                {
                    "id": str(uuid.uuid4()),
                    "player_id": self.ansh_id,
                    "game_type": "tango",
                    "wins": 0,
                    "losses": 0,
                    "draws": 0,
                    "current_streak": 0,
                    "best_streak": 0,
                    "total_moves": 0,
                    "takebacks_used": 0,
                    "extras": {},
                },
                {
                    "id": str(uuid.uuid4()),
                    "player_id": self.anisha_id,
                    "game_type": "tango",
                    "wins": 0,
                    "losses": 0,
                    "draws": 0,
                    "current_streak": 0,
                    "best_streak": 0,
                    "total_moves": 0,
                    "takebacks_used": 0,
                    "extras": {},
                },
            ],
        }

    def table(self, name: str) -> _FakeTableQuery:
        return _FakeTableQuery(self, name)

    def rpc(self, name: str, params: dict[str, Any]) -> _FakeRpcCall:
        return _FakeRpcCall(self, name, params)

    def _matches(self, row: dict[str, Any], filters: list[tuple[str, str, Any]]) -> bool:
        for op, col, val in filters:
            if op == "eq" and row.get(col) != val:
                return False
            if op == "in" and row.get(col) not in val:
                return False
        return True

    def _exec_table(self, q: _FakeTableQuery) -> _FakeResp:
        with self._lock:
            rows = self.tables[q._table]
            if q._op == "insert":
                item = copy.deepcopy(q._payload)
                if q._table == "game_sessions":
                    item.setdefault("id", str(uuid.uuid4()))
                    item.setdefault("created_at", self.clock.now().isoformat())
                    item.setdefault("finished_at", None)
                elif q._table == "player_stats":
                    item.setdefault("id", str(uuid.uuid4()))
                    item.setdefault("wins", 0)
                    item.setdefault("losses", 0)
                    item.setdefault("draws", 0)
                    item.setdefault("current_streak", 0)
                    item.setdefault("best_streak", 0)
                    item.setdefault("total_moves", 0)
                    item.setdefault("takebacks_used", 0)
                    item.setdefault("extras", {})
                elif q._table == "tango_games":
                    defaults = {
                        "title": None,
                        "mode": "versus",
                        "difficulty": "medium",
                        "status": "waiting",
                        "version": 1,
                        "seed": None,
                        "countdown_ms": 4000,
                        "starts_at": None,
                        "actual_started_at": None,
                        "settle_at": None,
                        "finished_at": None,
                        "p1_ready": False,
                        "p2_ready": False,
                        "p1_ready_at": None,
                        "p2_ready_at": None,
                        "p1_last_seen_at": None,
                        "p2_last_seen_at": None,
                        "p1_board_fetched_at": None,
                        "p2_board_fetched_at": None,
                        "p1_filled_count": 0,
                        "p2_filled_count": 0,
                        "p1_finished_at": None,
                        "p2_finished_at": None,
                        "p1_elapsed_ms": None,
                        "p2_elapsed_ms": None,
                        "p1_client_elapsed_ms": None,
                        "p2_client_elapsed_ms": None,
                        "p1_server_elapsed_ms": None,
                        "p2_server_elapsed_ms": None,
                        "p1_timing_source": None,
                        "p2_timing_source": None,
                        "p1_forfeited": False,
                        "p2_forfeited": False,
                        "winner_id": None,
                        "result": None,
                        "margin_ms": None,
                        "stats_recorded": False,
                        "rematch_session_id": None,
                        "updated_at": self.clock.now().isoformat(),
                    }
                    for k, v in defaults.items():
                        item.setdefault(k, v)
                rows.append(item)
                return _FakeResp([copy.deepcopy(item)])

            if q._op == "update":
                updated = []
                for row in rows:
                    if self._matches(row, q._filters):
                        row.update(copy.deepcopy(q._payload))
                        updated.append(copy.deepcopy(row))
                return _FakeResp(updated)

            if q._op == "delete":
                kept = []
                deleted = []
                for row in rows:
                    if self._matches(row, q._filters):
                        deleted.append(row)
                    else:
                        kept.append(row)
                self.tables[q._table] = kept
                if q._table == "game_sessions":
                    del_ids = {r["id"] for r in deleted}
                    self.tables["tango_games"] = [
                        g for g in self.tables["tango_games"] if g["session_id"] not in del_ids
                    ]
                return _FakeResp(deleted)

            # select
            matched = [copy.deepcopy(r) for r in rows if self._matches(r, q._filters)]
            if q._table == "tango_games" and "game_sessions!" in q._select_cols:
                if "game_sessions!tango_games_session_id_fkey!inner" not in q._select_cols:
                    raise RuntimeError(
                        "PGRST201: Could not embed because more than one relationship was found for 'tango_games' and 'game_sessions'"
                    )
                sess_by_id = {s["id"]: s for s in self.tables["game_sessions"]}
                joined = []
                for r in matched:
                    s = sess_by_id.get(r["session_id"])
                    if s:
                        r["game_sessions"] = copy.deepcopy(s)
                        joined.append(r)
                matched = joined
            if q._order:
                col, desc = q._order
                matched.sort(key=lambda r: r.get(col) or "", reverse=desc)
            if q._limit is not None:
                matched = matched[: q._limit]
            return _FakeResp(matched)

    def _find_match(self, session_id: str) -> dict[str, Any] | None:
        for row in self.tables["tango_games"]:
            if row["session_id"] == session_id:
                return row
        return None

    def _find_or_create_stats(self, player_id: str) -> dict[str, Any]:
        for row in self.tables["player_stats"]:
            if row["player_id"] == player_id and row["game_type"] == "tango":
                return row
        row = {
            "id": str(uuid.uuid4()),
            "player_id": player_id,
            "game_type": "tango",
            "wins": 0,
            "losses": 0,
            "draws": 0,
            "current_streak": 0,
            "best_streak": 0,
            "total_moves": 0,
            "takebacks_used": 0,
            "extras": {},
        }
        self.tables["player_stats"].append(row)
        return row

    def _record_solve_time(self, player_id: str | None, elapsed_ms: int | None) -> None:
        if not player_id or not elapsed_ms or elapsed_ms <= 0:
            return
        st = self._find_or_create_stats(player_id)
        extras = dict(st.get("extras") or {})
        old_best = extras.get("best_time_ms")
        old_solves = int(extras.get("total_solves") or 0)
        old_total = int(extras.get("total_solve_ms") or 0)
        new_best = elapsed_ms if old_best is None else min(int(old_best), elapsed_ms)
        new_solves = old_solves + 1
        new_total = old_total + elapsed_ms
        extras.update(
            {
                "best_time_ms": new_best,
                "total_solves": new_solves,
                "total_solve_ms": new_total,
                "avg_time_ms": round(new_total / new_solves),
            }
        )
        st["extras"] = extras

    def _finalize_locked(self, game: dict[str, Any]) -> dict[str, Any]:
        if game["status"] in ("finished", "abandoned"):
            return game
        now = self.clock.now()
        now_iso = now.isoformat()
        p1_fin = game["p1_finished_at"] is not None and not game["p1_forfeited"]
        p2_fin = game["p2_finished_at"] is not None and not game["p2_forfeited"]

        winner_id = None
        loser_id = None
        result = None
        margin_ms = None

        if game["mode"] == "solo":
            if p1_fin:
                result = "solo_complete"
                winner_id = game["player1_id"]
            else:
                result = "abandoned"
        else:
            if p1_fin and p2_fin:
                if game["p1_elapsed_ms"] < game["p2_elapsed_ms"]:
                    winner_id = game["player1_id"]
                    loser_id = game["player2_id"]
                    result = "p1_win"
                    margin_ms = game["p2_elapsed_ms"] - game["p1_elapsed_ms"]
                elif game["p2_elapsed_ms"] < game["p1_elapsed_ms"]:
                    winner_id = game["player2_id"]
                    loser_id = game["player1_id"]
                    result = "p2_win"
                    margin_ms = game["p1_elapsed_ms"] - game["p2_elapsed_ms"]
                else:
                    winner_id = None
                    result = "draw"
                    margin_ms = 0
            elif p1_fin:
                winner_id = game["player1_id"]
                loser_id = game["player2_id"]
                result = "p1_win"
            elif p2_fin:
                winner_id = game["player2_id"]
                loser_id = game["player1_id"]
                result = "p2_win"
            elif game["p1_forfeited"] and not game["p2_forfeited"]:
                winner_id = game["player2_id"]
                loser_id = game["player1_id"]
                result = "p2_win"
            elif game["p2_forfeited"] and not game["p1_forfeited"]:
                winner_id = game["player1_id"]
                loser_id = game["player2_id"]
                result = "p1_win"
            else:
                result = "abandoned"

        if (
            game["mode"] == "versus"
            and not game["stats_recorded"]
            and result in ("p1_win", "p2_win", "draw")
            and game["player2_id"]
        ):
            if result == "draw":
                for pid in (game["player1_id"], game["player2_id"]):
                    st = self._find_or_create_stats(pid)
                    st["draws"] += 1
                    st["current_streak"] = 0
            else:
                wst = self._find_or_create_stats(winner_id)
                lst = self._find_or_create_stats(loser_id)
                wst["wins"] += 1
                wst["current_streak"] = wst["current_streak"] + 1 if wst["current_streak"] >= 0 else 1
                wst["best_streak"] = max(wst["best_streak"], wst["current_streak"])
                wst["extras"] = {**(wst.get("extras") or {}), "last_win_at": now_iso}
                lst["losses"] += 1
                lst["current_streak"] = lst["current_streak"] - 1 if lst["current_streak"] <= 0 else -1

            if p1_fin:
                self._record_solve_time(game["player1_id"], game["p1_elapsed_ms"])
            if p2_fin:
                self._record_solve_time(game["player2_id"], game["p2_elapsed_ms"])
            game["stats_recorded"] = True

        game["status"] = "abandoned" if result == "abandoned" else "finished"
        game["winner_id"] = winner_id
        game["result"] = result
        game["margin_ms"] = margin_ms
        game["finished_at"] = game["finished_at"] or now_iso
        game["version"] += 1
        game["updated_at"] = now_iso

        for s in self.tables["game_sessions"]:
            if s["id"] == game["session_id"]:
                s["status"] = game["status"]
                s["finished_at"] = s["finished_at"] or now_iso
        return game

    def _exec_rpc(self, name: str, params: dict[str, Any]) -> dict[str, Any]:
        with self._lock:
            now = self.clock.now()
            now_iso = now.isoformat()
            now_ms = int(round(now.timestamp() * 1000))
            sid = params["p_session_id"]
            game = self._find_match(sid)
            if not game:
                return {"ok": False, "error": "not_found"}

            if name == "rpc_tango_set_ready":
                pid = params["p_player_id"]
                ready = bool(params["p_ready"])
                countdown_ms = int(params.get("p_countdown_ms", 4000))
                if pid == game["player1_id"]:
                    is_p1 = True
                elif pid == game["player2_id"]:
                    is_p1 = False
                else:
                    return {"ok": False, "error": "forbidden"}
                if game["status"] != "waiting":
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}
                if is_p1:
                    game["p1_ready"] = ready
                    game["p1_ready_at"] = now_iso if ready else None
                    game["p1_last_seen_at"] = now_iso
                else:
                    game["p2_ready"] = ready
                    game["p2_ready_at"] = now_iso if ready else None
                    game["p2_last_seen_at"] = now_iso
                if game["mode"] == "versus" and game["p1_ready"] and game["p2_ready"]:
                    game["status"] = "countdown"
                    game["countdown_ms"] = countdown_ms
                    game["starts_at"] = (now + timedelta(milliseconds=countdown_ms)).isoformat()
                game["version"] += 1
                game["updated_at"] = now_iso
                return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}

            if name == "rpc_tango_reveal_board":
                pid = params["p_player_id"]
                if pid == game["player1_id"]:
                    is_p1 = True
                elif pid == game["player2_id"]:
                    is_p1 = False
                else:
                    return {"ok": False, "error": "forbidden"}
                if game["status"] == "waiting":
                    return {"ok": False, "error": "not_started"}
                if game["status"] == "abandoned":
                    return {"ok": False, "error": "abandoned"}
                if game["status"] == "countdown" and game["starts_at"]:
                    starts_dt = datetime.fromisoformat(game["starts_at"])
                    if now < starts_dt:
                        rem = max(1, int((starts_dt - now).total_seconds() * 1000 + 0.999))
                        return {
                            "ok": True,
                            "revealed": False,
                            "retry_after_ms": rem,
                            "server_now_ms": now_ms,
                            "board_fetched_at_ms": None,
                            "match": copy.deepcopy(game),
                        }
                    game["status"] = "active"
                    game["actual_started_at"] = game["actual_started_at"] or now_iso
                    game["version"] += 1
                if is_p1:
                    game["p1_board_fetched_at"] = game["p1_board_fetched_at"] or now_iso
                    game["p1_last_seen_at"] = now_iso
                    fetched = game["p1_board_fetched_at"]
                else:
                    game["p2_board_fetched_at"] = game["p2_board_fetched_at"] or now_iso
                    game["p2_last_seen_at"] = now_iso
                    fetched = game["p2_board_fetched_at"]
                game["updated_at"] = now_iso
                fetched_ms = int(round(datetime.fromisoformat(fetched).timestamp() * 1000))
                return {
                    "ok": True,
                    "revealed": True,
                    "retry_after_ms": None,
                    "server_now_ms": now_ms,
                    "board_fetched_at_ms": fetched_ms,
                    "match": copy.deepcopy(game),
                }

            if name == "rpc_tango_submit_solution":
                pid = params["p_player_id"]
                grid = params["p_grid"]
                client_ms = params.get("p_client_elapsed_ms")
                settlement_ms = int(params.get("p_settlement_ms", 2500))
                if pid == game["player1_id"]:
                    is_p1 = True
                    caller_forf = game["p1_forfeited"]
                    already = game["p1_finished_at"] is not None and not game["p1_forfeited"]
                    fetched = game["p1_board_fetched_at"]
                    opp_fin = game["p2_finished_at"] is not None and not game["p2_forfeited"]
                    opp_forf = game["p2_forfeited"]
                elif pid == game["player2_id"]:
                    is_p1 = False
                    caller_forf = game["p2_forfeited"]
                    already = game["p2_finished_at"] is not None and not game["p2_forfeited"]
                    fetched = game["p2_board_fetched_at"]
                    opp_fin = game["p1_finished_at"] is not None and not game["p1_forfeited"]
                    opp_forf = game["p1_forfeited"]
                else:
                    return {"ok": False, "error": "forbidden"}
                if caller_forf:
                    return {"ok": False, "error": "already_forfeited"}
                if already:
                    return {
                        "ok": True,
                        "idempotent": True,
                        "server_now_ms": now_ms,
                        "match": copy.deepcopy(game),
                    }
                if game["status"] not in ("active", "settling", "finished"):
                    return {"ok": False, "error": "not_active"}
                if grid != game["solution"]:
                    return {"ok": False, "error": "invalid_solution"}

                base_start = datetime.fromisoformat(
                    game["starts_at"] or game["actual_started_at"] or now_iso
                )
                eff_start = base_start
                if fetched:
                    f_dt = datetime.fromisoformat(fetched)
                    eff_start = min(max(f_dt, base_start), base_start + timedelta(seconds=3))

                srv_ms = max(1, int(round((now - eff_start).total_seconds() * 1000)))
                if (
                    client_ms is not None
                    and client_ms >= 500
                    and client_ms <= srv_ms + 100
                    and client_ms >= srv_ms - 3000
                ):
                    official_ms = min(client_ms, srv_ms)
                    timing_source = "client_verified"
                else:
                    official_ms = srv_ms
                    timing_source = "server_clamped"

                prefix = "p1" if is_p1 else "p2"
                game[f"{prefix}_finished_at"] = now_iso
                game[f"{prefix}_elapsed_ms"] = official_ms
                game[f"{prefix}_client_elapsed_ms"] = client_ms
                game[f"{prefix}_server_elapsed_ms"] = srv_ms
                game[f"{prefix}_timing_source"] = timing_source
                game[f"{prefix}_filled_count"] = 36
                game[f"{prefix}_last_seen_at"] = now_iso
                game["version"] += 1
                game["updated_at"] = now_iso

                if game["status"] == "finished":
                    if game["mode"] == "versus":
                        self._record_solve_time(pid, official_ms)
                        if game["winner_id"] != pid:
                            win_ms = (
                                game["p1_elapsed_ms"]
                                if game["winner_id"] == game["player1_id"]
                                else game["p2_elapsed_ms"]
                            )
                            if win_ms is not None and game["margin_ms"] is None:
                                game["margin_ms"] = max(0, official_ms - win_ms)
                                game["version"] += 1
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}

                if game["mode"] == "solo" or opp_fin or opp_forf:
                    self._finalize_locked(game)
                else:
                    game["status"] = "settling"
                    game["settle_at"] = (now + timedelta(milliseconds=settlement_ms)).isoformat()
                    game["version"] += 1
                    game["updated_at"] = now_iso
                return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}

            if name == "rpc_tango_try_settle":
                if game["status"] == "settling" and game["settle_at"]:
                    if now >= datetime.fromisoformat(game["settle_at"]):
                        self._finalize_locked(game)
                return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}

            if name == "rpc_tango_forfeit":
                pid = params["p_player_id"]
                if pid == game["player1_id"]:
                    is_p1 = True
                elif pid == game["player2_id"]:
                    is_p1 = False
                else:
                    return {"ok": False, "error": "forbidden"}
                if game["status"] == "abandoned":
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}
                if game["status"] in ("waiting", "countdown"):
                    game["status"] = "abandoned"
                    game["result"] = "abandoned"
                    game["finished_at"] = now_iso
                    game["version"] += 1
                    game["updated_at"] = now_iso
                    for s in self.tables["game_sessions"]:
                        if s["id"] == sid:
                            s["status"] = "abandoned"
                            s["finished_at"] = now_iso
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}
                if game["status"] == "finished":
                    prefix = "p1" if is_p1 else "p2"
                    if game[f"{prefix}_finished_at"] is None and not game[f"{prefix}_forfeited"]:
                        game[f"{prefix}_forfeited"] = True
                        game["version"] += 1
                        game["updated_at"] = now_iso
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}
                prefix = "p1" if is_p1 else "p2"
                if game[f"{prefix}_finished_at"] is not None and not game[f"{prefix}_forfeited"]:
                    return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}
                game[f"{prefix}_forfeited"] = True
                game[f"{prefix}_finished_at"] = game[f"{prefix}_finished_at"] or now_iso
                self._finalize_locked(game)
                return {"ok": True, "server_now_ms": now_ms, "match": copy.deepcopy(game)}

            if name == "rpc_tango_link_rematch":
                new_sid = params["p_new_session_id"]
                if game["rematch_session_id"]:
                    return {
                        "ok": True,
                        "linked": False,
                        "rematch_session_id": game["rematch_session_id"],
                    }
                game["rematch_session_id"] = new_sid
                game["version"] += 1
                game["updated_at"] = now_iso
                return {"ok": True, "linked": True, "rematch_session_id": new_sid}

            raise ValueError(f"Unknown RPC: {name}")


class TangoApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.clock = FakeClock()
        self.db = FakeSupabase(self.clock)
        self.client = TestClient(main.app)
        self.ansh_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('ansh')}"
        }
        self.anisha_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('anisha')}"
        }

        self.patchers = [
            patch.object(tango_service, "is_supabase_configured", return_value=True),
            patch.object(tango_service, "get_supabase_client", return_value=self.db),
            patch.object(tango_service, "_now_utc", side_effect=self.clock.now),
            patch.object(tango_service, "server_time_ms", side_effect=self.clock.now_ms),
            patch.object(players_service, "is_supabase_configured", return_value=True),
            patch.object(players_service, "get_supabase_client", return_value=self.db),
            patch.object(stats_service, "is_supabase_configured", return_value=True),
            patch.object(stats_service, "get_supabase_client", return_value=self.db),
        ]
        for p in self.patchers:
            p.start()

    def tearDown(self) -> None:
        for p in reversed(self.patchers):
            p.stop()

    def _start_versus_match(self, difficulty: str = "easy") -> tuple[str, str]:
        resp = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": difficulty},
            headers=self.ansh_headers,
        )
        self.assertEqual(resp.status_code, 201, resp.text)
        sid = resp.json()["session_id"]

        r1 = self.client.post(
            f"/api/tango/matches/{sid}/ready",
            json={"ready": True},
            headers=self.ansh_headers,
        )
        self.assertEqual(r1.status_code, 200)
        r2 = self.client.post(
            f"/api/tango/matches/{sid}/ready",
            json={"ready": True},
            headers=self.anisha_headers,
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["status"], "countdown")

        self.clock.advance(milliseconds=4050)
        rev1 = self.client.post(f"/api/tango/matches/{sid}/reveal", headers=self.ansh_headers)
        rev2 = self.client.post(f"/api/tango/matches/{sid}/reveal", headers=self.anisha_headers)
        self.assertEqual(rev1.status_code, 200)
        self.assertEqual(rev2.status_code, 200)
        self.assertTrue(rev1.json()["revealed"])
        self.assertTrue(rev2.json()["revealed"])

        raw = self.db._find_match(sid)
        assert raw is not None
        return sid, raw["solution"]

    def test_time_endpoint_unauthenticated_and_no_store(self) -> None:
        resp = self.client.get("/api/tango/time")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.headers.get("cache-control"), "no-store")
        self.assertEqual(resp.json()["server_now_ms"], self.clock.now_ms())

    def test_auth_required_on_match_endpoints(self) -> None:
        self.assertEqual(self.client.get("/api/tango/matches").status_code, 401)
        self.assertEqual(self.client.get("/api/tango/stats").status_code, 401)

    def test_create_versus_match_hides_puzzle_and_solution(self) -> None:
        resp = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": "medium", "title": "Evening Race"},
            headers=self.ansh_headers,
        )
        self.assertEqual(resp.status_code, 201)
        data = resp.json()
        self.assertEqual(data["status"], "waiting")
        self.assertEqual(data["title"], "Evening Race")
        self.assertIsNone(data["puzzle"])
        self.assertIsNone(data["solution"])
        self.assertEqual(data["you"]["player"]["slug"], "ansh")
        self.assertEqual(data["opponent"]["player"]["slug"], "anisha")

    def test_simultaneous_ready_up_transitions_to_countdown(self) -> None:
        sid = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": "easy"},
            headers=self.ansh_headers,
        ).json()["session_id"]

        def call_ready(headers: dict[str, str]):
            return self.client.post(
                f"/api/tango/matches/{sid}/ready",
                json={"ready": True},
                headers=headers,
            )

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(call_ready, self.ansh_headers)
            f2 = pool.submit(call_ready, self.anisha_headers)
            r1, r2 = f1.result(), f2.result()

        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)

        final = self.client.get(f"/api/tango/matches/{sid}", headers=self.ansh_headers).json()
        self.assertEqual(final["status"], "countdown")
        self.assertIsNotNone(final["starts_at_ms"])
        self.assertIsNone(final["puzzle"])
        self.assertIsNone(final["solution"])

    def test_early_reveal_withholds_puzzle_then_reveals_immutably(self) -> None:
        sid = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": "easy"},
            headers=self.ansh_headers,
        ).json()["session_id"]
        self.client.post(
            f"/api/tango/matches/{sid}/ready", json={"ready": True}, headers=self.ansh_headers
        )
        self.client.post(
            f"/api/tango/matches/{sid}/ready", json={"ready": True}, headers=self.anisha_headers
        )

        # 500ms before starts_at -> strictly withheld
        self.clock.advance(milliseconds=3500)
        early = self.client.post(f"/api/tango/matches/{sid}/reveal", headers=self.ansh_headers)
        self.assertEqual(early.status_code, 200)
        body = early.json()
        self.assertFalse(body["revealed"])
        self.assertIsNone(body["puzzle"])
        self.assertGreaterEqual(body["retry_after_ms"], 450)

        # After starts_at -> simultaneous reveal works
        self.clock.advance(milliseconds=550)
        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(
                self.client.post, f"/api/tango/matches/{sid}/reveal", headers=self.ansh_headers
            )
            f2 = pool.submit(
                self.client.post, f"/api/tango/matches/{sid}/reveal", headers=self.anisha_headers
            )
            rev1, rev2 = f1.result().json(), f2.result().json()

        self.assertTrue(rev1["revealed"])
        self.assertTrue(rev2["revealed"])
        self.assertEqual(rev1["puzzle"], rev2["puzzle"])
        first_fetched_ms = rev1["board_fetched_at_ms"]
        self.assertIsNotNone(first_fetched_ms)

        # Re-calling reveal 5s later (page reload) does not reset board_fetched_at_ms
        self.clock.advance(seconds=5)
        rev_again = self.client.post(
            f"/api/tango/matches/{sid}/reveal", headers=self.ansh_headers
        ).json()
        self.assertEqual(rev_again["board_fetched_at_ms"], first_fetched_ms)

    def test_state_endpoint_etag_and_progress_updates(self) -> None:
        sid, _ = self._start_versus_match()
        s1 = self.client.get(f"/api/tango/matches/{sid}/state", headers=self.ansh_headers)
        self.assertEqual(s1.status_code, 200)
        etag = s1.headers.get("etag")
        self.assertIsNotNone(etag)
        ver = s1.json()["version"]
        self.assertEqual(etag, f'"v{ver}"')

        # Unchanged poll returns 304 via If-None-Match and via since_version
        s2 = self.client.get(
            f"/api/tango/matches/{sid}/state",
            headers={**self.ansh_headers, "If-None-Match": etag},
        )
        self.assertEqual(s2.status_code, 304)
        s3 = self.client.get(
            f"/api/tango/matches/{sid}/state?since_version={ver}",
            headers=self.ansh_headers,
        )
        self.assertEqual(s3.status_code, 304)

        # Opponent progress update bumps version and appears in state
        prog = self.client.post(
            f"/api/tango/matches/{sid}/progress",
            json={"filled_count": 17},
            headers=self.anisha_headers,
        )
        self.assertEqual(prog.status_code, 204)

        s4 = self.client.get(
            f"/api/tango/matches/{sid}/state",
            headers={**self.ansh_headers, "If-None-Match": etag},
        )
        self.assertEqual(s4.status_code, 200)
        self.assertEqual(s4.json()["opponent"]["filled_count"], 17)

    def test_invalid_solution_rejected_without_mutating_match(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(seconds=10)
        wrong_grid = ("M" if solution[0] == "S" else "S") + solution[1:]
        resp = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": wrong_grid, "client_elapsed_ms": 9900},
            headers=self.ansh_headers,
        )
        self.assertEqual(resp.status_code, 400)
        self.assertTrue(resp.json().get("detail"))

        detail = self.client.get(f"/api/tango/matches/{sid}", headers=self.ansh_headers).json()
        self.assertEqual(detail["status"], "active")
        self.assertFalse(detail["you"]["finished"])

    def test_network_reordered_close_finish_within_settlement_window(self) -> None:
        sid, solution = self._start_versus_match()

        # Ansh (Wi-Fi) arrives first at 40.240s with verified client_elapsed_ms=40220
        self.clock.advance(milliseconds=40240)
        r_ansh = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 40220},
            headers=self.ansh_headers,
        )
        self.assertEqual(r_ansh.status_code, 200)
        d_ansh = r_ansh.json()
        self.assertEqual(d_ansh["status"], "settling")
        self.assertIsNone(d_ansh["winner_id"])
        self.assertEqual(d_ansh["you"]["elapsed_ms"], 40220)
        self.assertEqual(d_ansh["you"]["timing_source"], "client_verified")

        # Anisha (LTE) solved 120ms faster (40100ms), arrives 300ms later inside 2.5s window
        self.clock.advance(milliseconds=300)
        r_anisha = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 40100},
            headers=self.anisha_headers,
        )
        self.assertEqual(r_anisha.status_code, 200)
        d_anisha = r_anisha.json()
        self.assertEqual(d_anisha["status"], "finished")
        self.assertEqual(d_anisha["winner_id"], self.db.anisha_id)
        self.assertEqual(d_anisha["result"], "p2_win")
        self.assertEqual(d_anisha["margin_ms"], 120)
        self.assertEqual(d_anisha["you"]["timing_source"], "client_verified")

        stats = self.client.get("/api/tango/stats", headers=self.ansh_headers).json()
        self.assertEqual(stats["total_matches"], 1)
        self.assertEqual(stats["draws"], 0)
        self.assertEqual(stats["fastest_time_ms"], 40100)
        self.assertEqual(stats["fastest_player_slug"], "anisha")
        by_slug = {p["player"]["slug"]: p for p in stats["players"]}
        self.assertEqual(by_slug["anisha"]["wins"], 1)
        self.assertEqual(by_slug["ansh"]["losses"], 1)
        self.assertEqual(by_slug["ansh"]["best_time_ms"], 40220)

    def test_exact_millisecond_tie_is_draw(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(milliseconds=35200)
        self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 35100},
            headers=self.ansh_headers,
        )
        self.clock.advance(milliseconds=120)
        r2 = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 35100},
            headers=self.anisha_headers,
        )
        self.assertEqual(r2.status_code, 200)
        body = r2.json()
        self.assertEqual(body["status"], "finished")
        self.assertEqual(body["result"], "draw")
        self.assertIsNone(body["winner_id"])
        self.assertEqual(body["margin_ms"], 0)

        stats = self.client.get("/api/tango/stats", headers=self.ansh_headers).json()
        self.assertEqual(stats["draws"], 1)
        self.assertEqual(stats["total_matches"], 1)
        for entry in stats["players"]:
            self.assertEqual(entry["draws"], 1)
            self.assertEqual(entry["wins"], 0)

    def test_concurrent_settle_records_stats_strictly_once(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(milliseconds=25000)
        self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 24900},
            headers=self.ansh_headers,
        )
        self.clock.advance(milliseconds=2600)

        with ThreadPoolExecutor(max_workers=6) as pool:
            futs = [
                pool.submit(
                    self.client.post,
                    f"/api/tango/matches/{sid}/settle",
                    headers=self.ansh_headers if i % 2 == 0 else self.anisha_headers,
                )
                for i in range(6)
            ]
            results = [f.result() for f in futs]

        for r in results:
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["status"], "finished")
            self.assertEqual(r.json()["winner_id"], self.db.ansh_id)

        stats = self.client.get("/api/tango/stats", headers=self.ansh_headers).json()
        by_slug = {p["player"]["slug"]: p for p in stats["players"]}
        self.assertEqual(by_slug["ansh"]["wins"], 1)
        self.assertEqual(by_slug["anisha"]["losses"], 1)
        self.assertEqual(stats["total_matches"], 1)

    def test_runner_up_can_keep_finishing_after_match_finished(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(milliseconds=30000)
        self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 29900},
            headers=self.ansh_headers,
        )
        self.clock.advance(milliseconds=2600)
        settled = self.client.post(
            f"/api/tango/matches/{sid}/settle", headers=self.ansh_headers
        ).json()
        self.assertEqual(settled["status"], "finished")
        self.assertEqual(settled["winner_id"], self.db.ansh_id)
        self.assertIsNone(settled["margin_ms"])

        # Anisha finishes 10s later
        self.clock.advance(milliseconds=10000)
        post = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 42500},
            headers=self.anisha_headers,
        )
        self.assertEqual(post.status_code, 200)
        body = post.json()
        self.assertEqual(body["winner_id"], self.db.ansh_id)
        self.assertEqual(body["you"]["elapsed_ms"], 42500)
        self.assertEqual(body["margin_ms"], 12600)

        stats = self.client.get("/api/tango/stats", headers=self.anisha_headers).json()
        by_slug = {p["player"]["slug"]: p for p in stats["players"]}
        self.assertEqual(by_slug["ansh"]["wins"], 1)
        self.assertEqual(by_slug["anisha"]["losses"], 1)
        self.assertEqual(by_slug["anisha"]["total_solves"], 1)
        self.assertEqual(by_slug["anisha"]["best_time_ms"], 42500)

    def test_hybrid_timing_sanity_bounds_clamp_sleep_tamper_and_reload(self) -> None:
        # Case 1: Phone lock-screen freeze (client reports 10s less than server elapsed)
        sid1, sol1 = self._start_versus_match()
        self.clock.advance(milliseconds=45000)
        r1 = self.client.post(
            f"/api/tango/matches/{sid1}/submit",
            json={"grid": sol1, "client_elapsed_ms": 35000},
            headers=self.ansh_headers,
        ).json()
        self.assertEqual(r1["you"]["timing_source"], "server_clamped")
        self.assertEqual(r1["you"]["elapsed_ms"], 45000)

        # Case 2: Sub-500ms client report
        sid2, sol2 = self._start_versus_match()
        self.clock.advance(milliseconds=1200)
        r2 = self.client.post(
            f"/api/tango/matches/{sid2}/submit",
            json={"grid": sol2, "client_elapsed_ms": 100},
            headers=self.ansh_headers,
        ).json()
        self.assertEqual(r2["you"]["timing_source"], "server_clamped")
        self.assertEqual(r2["you"]["elapsed_ms"], 1200)

        # Case 3: Page reload fallback (client_elapsed_ms is None)
        sid3, sol3 = self._start_versus_match()
        self.clock.advance(milliseconds=22000)
        r3 = self.client.post(
            f"/api/tango/matches/{sid3}/submit",
            json={"grid": sol3, "client_elapsed_ms": None},
            headers=self.ansh_headers,
        ).json()
        self.assertEqual(r3["you"]["timing_source"], "server_clamped")
        self.assertEqual(r3["you"]["elapsed_ms"], 22000)

    def test_double_submit_idempotency(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(milliseconds=20000)
        responses = [
            self.client.post(
                f"/api/tango/matches/{sid}/submit",
                json={"grid": solution, "client_elapsed_ms": 19850},
                headers=self.ansh_headers,
            )
            for _ in range(3)
        ]
        for r in responses:
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()["you"]["elapsed_ms"], 19850)

    def test_simultaneous_rematch_creates_single_session(self) -> None:
        sid, solution = self._start_versus_match()
        self.clock.advance(milliseconds=15000)
        self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": solution, "client_elapsed_ms": 14900},
            headers=self.ansh_headers,
        )
        self.clock.advance(milliseconds=2600)
        self.client.post(f"/api/tango/matches/{sid}/settle", headers=self.ansh_headers)

        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(
                self.client.post, f"/api/tango/matches/{sid}/rematch", headers=self.ansh_headers
            )
            f2 = pool.submit(
                self.client.post, f"/api/tango/matches/{sid}/rematch", headers=self.anisha_headers
            )
            r1, r2 = f1.result(), f2.result()

        self.assertEqual(r1.status_code, 200)
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.json()["rematch_session_id"], r2.json()["rematch_session_id"])
        # Exactly 2 total matches exist (original + 1 rematch, zero orphans)
        matches = self.client.get("/api/tango/matches", headers=self.ansh_headers).json()
        self.assertEqual(len(matches), 2)

    def test_forfeit_waiting_and_active(self) -> None:
        # Waiting forfeit -> abandoned, no stats
        waiting_sid = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": "easy"},
            headers=self.ansh_headers,
        ).json()["session_id"]
        ab = self.client.post(
            f"/api/tango/matches/{waiting_sid}/forfeit", headers=self.ansh_headers
        ).json()
        self.assertEqual(ab["status"], "abandoned")
        self.assertEqual(ab["result"], "abandoned")
        self.assertIsNone(ab["solution"])

        # Active forfeit -> opponent wins, solution returned
        active_sid, sol = self._start_versus_match()
        self.clock.advance(seconds=8)
        ff = self.client.post(
            f"/api/tango/matches/{active_sid}/forfeit", headers=self.ansh_headers
        ).json()
        self.assertEqual(ff["status"], "finished")
        self.assertEqual(ff["winner_id"], self.db.anisha_id)
        self.assertEqual(ff["result"], "p2_win")
        self.assertEqual(ff["solution"], sol)

        stats = self.client.get("/api/tango/stats", headers=self.anisha_headers).json()
        self.assertEqual(stats["total_matches"], 1)
        by_slug = {p["player"]["slug"]: p for p in stats["players"]}
        self.assertEqual(by_slug["anisha"]["wins"], 1)

        # Winner finishing board after opponent forfeit must NOT produce fake margin_ms = 0
        self.clock.advance(seconds=5)
        winner_finish = self.client.post(
            f"/api/tango/matches/{active_sid}/submit",
            json={"grid": sol, "client_elapsed_ms": 13000},
            headers=self.anisha_headers,
        )
        self.assertEqual(winner_finish.status_code, 200)
        wf = winner_finish.json()
        self.assertEqual(wf["winner_id"], self.db.anisha_id)
        self.assertEqual(wf["you"]["elapsed_ms"], 13000)
        self.assertIsNone(wf["margin_ms"])

    def test_already_finished_player_forfeit_during_settling_is_noop(self) -> None:
        sid, sol = self._start_versus_match()
        self.clock.advance(milliseconds=18000)
        sub = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": sol, "client_elapsed_ms": 17900},
            headers=self.ansh_headers,
        ).json()
        self.assertEqual(sub["status"], "settling")

        # Ansh (already finished) calls forfeit during settling -> idempotent no-op
        ff = self.client.post(
            f"/api/tango/matches/{sid}/forfeit", headers=self.ansh_headers
        ).json()
        self.assertEqual(ff["status"], "settling")
        self.assertFalse(ff["you"]["forfeited"])
        self.assertTrue(ff["you"]["finished"])

        self.clock.advance(milliseconds=2600)
        settled = self.client.post(
            f"/api/tango/matches/{sid}/settle", headers=self.ansh_headers
        ).json()
        self.assertEqual(settled["status"], "finished")
        self.assertEqual(settled["winner_id"], self.db.ansh_id)

    def test_solo_mode_immediate_start_private_and_unranked(self) -> None:
        resp = self.client.post(
            "/api/tango/matches",
            json={"mode": "solo", "difficulty": "easy"},
            headers=self.ansh_headers,
        )
        self.assertEqual(resp.status_code, 201)
        body = resp.json()
        sid = body["session_id"]
        self.assertEqual(body["status"], "active")
        self.assertIsNotNone(body["puzzle"])
        self.assertIsNone(body["opponent"])

        # Private from Anisha
        self.assertEqual(
            self.client.get(f"/api/tango/matches/{sid}", headers=self.anisha_headers).status_code,
            403,
        )
        anisha_list = self.client.get("/api/tango/matches", headers=self.anisha_headers).json()
        self.assertEqual(len(anisha_list), 0)

        raw = self.db._find_match(sid)
        assert raw is not None
        self.clock.advance(milliseconds=18500)
        done = self.client.post(
            f"/api/tango/matches/{sid}/submit",
            json={"grid": raw["solution"], "client_elapsed_ms": 18400},
            headers=self.ansh_headers,
        ).json()
        self.assertEqual(done["status"], "finished")
        self.assertEqual(done["result"], "solo_complete")
        self.assertEqual(done["you"]["elapsed_ms"], 18400)

        # Does not alter H2H ranked stats
        stats = self.client.get("/api/tango/stats", headers=self.ansh_headers).json()
        self.assertEqual(stats["total_matches"], 0)

    def test_list_matches_orders_active_first_and_matches_summary_contract(self) -> None:
        finished_sid, sol = self._start_versus_match()
        self.clock.advance(seconds=10)
        self.client.post(
            f"/api/tango/matches/{finished_sid}/submit",
            json={"grid": sol, "client_elapsed_ms": 9900},
            headers=self.ansh_headers,
        )
        self.clock.advance(seconds=3)
        self.client.post(f"/api/tango/matches/{finished_sid}/settle", headers=self.ansh_headers)

        active_sid = self.client.post(
            "/api/tango/matches",
            json={"mode": "versus", "difficulty": "hard", "title": "Round 2"},
            headers=self.anisha_headers,
        ).json()["session_id"]

        items = self.client.get("/api/tango/matches", headers=self.ansh_headers).json()
        self.assertEqual(len(items), 2)
        self.assertEqual(items[0]["session_id"], active_sid)
        self.assertEqual(items[0]["status"], "waiting")
        self.assertEqual(items[0]["p1_slug"], "anisha")
        self.assertEqual(items[0]["p2_slug"], "ansh")
        self.assertEqual(items[1]["session_id"], finished_sid)
        self.assertEqual(items[1]["winner_slug"], "ansh")
        self.assertEqual(items[1]["p1_elapsed_ms"], 9900)


if __name__ == "__main__":
    unittest.main(verbosity=2)
