from __future__ import annotations

import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("SESSION_SECRET", "test-chess-undo-secret")

from fastapi.testclient import TestClient

import chess_logic
import main
import session_auth
from services import chess as chess_service
from services import players as players_service
from services import stats as stats_service

ANSH = {"id": "p-ansh", "slug": "ansh", "display_name": "Ansh"}
ANISHA = {"id": "p-anisha", "slug": "anisha", "display_name": "Anisha"}
PLAYERS_BY_SLUG = {"ansh": ANSH, "anisha": ANISHA}
PLAYERS_BY_ID = {ANSH["id"]: ANSH, ANISHA["id"]: ANISHA}


class FakeResp:
    def __init__(self, data):
        self.data = data


class FakeTable:
    def __init__(self, db: FakeSupabase, name: str):
        self.db = db
        self.name = name
        self._op = "select"
        self._payload = None
        self._filters: list[tuple[str, object]] = []

    def select(self, *_a, **_k):
        self._op = "select"
        return self

    def update(self, payload: dict):
        self._op = "update"
        self._payload = dict(payload)
        return self

    def delete(self):
        self._op = "delete"
        return self

    def eq(self, col: str, val: object):
        self._filters.append((col, val))
        return self

    def order(self, *_a, **_k):
        return self

    def limit(self, *_a, **_k):
        return self

    def _match(self, row: dict) -> bool:
        return all(row.get(k) == v for k, v in self._filters)

    def execute(self):
        rows = self.db.tables[self.name]
        if self._op == "select":
            return FakeResp([dict(r) for r in rows if self._match(r)])
        if self._op == "update":
            updated = []
            for r in rows:
                if self._match(r):
                    r.update(self._payload)
                    updated.append(dict(r))
            return FakeResp(updated)
        if self._op == "delete":
            kept, removed = [], []
            for r in rows:
                if self._match(r):
                    removed.append(dict(r))
                else:
                    kept.append(r)
            self.db.tables[self.name] = kept
            return FakeResp(removed)
        raise AssertionError(self._op)


class FakeSupabase:
    def __init__(self):
        after_e4 = chess_logic.apply_move(
            chess_logic.STARTING_FEN, "e2", "e4", None
        )
        self.tables = {
            "chess_games": [
                {
                    "session_id": "sess-1",
                    "title": "Test Game",
                    "starting_fen": chess_logic.STARTING_FEN,
                    "is_chess960": False,
                    "creator_id": ANSH["id"],
                    "fen": after_e4["fen"],
                    "pgn": after_e4["pgn"],
                    "white_player_id": ANSH["id"],
                    "black_player_id": ANISHA["id"],
                    "status": "active",
                    "winner_id": None,
                    "result": None,
                    "turn": "b",
                    "initial_time_ms": None,
                    "created_at": "2027-01-01T00:00:00+00:00",
                    "updated_at": "2027-01-01T00:00:01+00:00",
                }
            ],
            "chess_moves": [
                {
                    "id": "move-1",
                    "session_id": "sess-1",
                    "move_number": 1,
                    "player_id": ANSH["id"],
                    "san": "e4",
                    "fen_after": after_e4["fen"],
                    "created_at": "2027-01-01T00:00:01+00:00",
                }
            ],
            "game_sessions": [
                {
                    "id": "sess-1",
                    "game_type": "chess",
                    "status": "active",
                    "created_at": "2027-01-01T00:00:00+00:00",
                }
            ],
        }

    def table(self, name: str):
        return FakeTable(self, name)


class ChessUndoOwnershipTests(unittest.TestCase):
    def setUp(self):
        self.db = FakeSupabase()
        self.client = TestClient(main.app)
        self.ansh_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('ansh')}"
        }
        self.anisha_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('anisha')}"
        }
        self.takebacks: list[str] = []
        self._patches = [
            patch.object(chess_service, "get_supabase_client", return_value=self.db),
            patch.object(
                players_service,
                "get_player_by_slug",
                side_effect=lambda s: PLAYERS_BY_SLUG.get(s),
            ),
            patch.object(
                players_service,
                "get_all_players",
                return_value=[ANSH, ANISHA],
            ),
            patch.object(
                stats_service,
                "increment_takebacks",
                side_effect=lambda pid, n=1: self.takebacks.append(pid),
            ),
        ]
        for p in self._patches:
            p.start()

    def tearDown(self):
        for p in self._patches:
            p.stop()

    def test_opponent_cannot_take_back_your_move_but_you_can(self):
        # Ansh (White) just played e4, so it is Anisha's (Black) turn.
        # Anisha MUST NOT be able to undo Ansh's move.
        res_anisha = self.client.post(
            "/api/chess/games/sess-1/undo", headers=self.anisha_headers
        )
        self.assertEqual(res_anisha.status_code, 403)
        self.assertIn("your own last move", res_anisha.json()["detail"].lower())
        self.assertEqual(len(self.db.tables["chess_moves"]), 1)
        self.assertEqual(self.takebacks, [])

        # Ansh (who played the last move) CAN take back his own move.
        res_ansh = self.client.post(
            "/api/chess/games/sess-1/undo", headers=self.ansh_headers
        )
        self.assertEqual(res_ansh.status_code, 200)
        body = res_ansh.json()
        self.assertEqual(body["move_count"], 0)
        self.assertEqual(body["turn"], "w")
        self.assertEqual(body["fen"], chess_logic.STARTING_FEN)
        self.assertEqual(self.takebacks, [ANSH["id"]])

        # With 0 moves left, undo returns 400.
        res_empty = self.client.post(
            "/api/chess/games/sess-1/undo", headers=self.ansh_headers
        )
        self.assertEqual(res_empty.status_code, 400)


if __name__ == "__main__":
    unittest.main()
