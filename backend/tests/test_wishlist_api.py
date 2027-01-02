from __future__ import annotations

import os
import sys
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("SESSION_SECRET", "test-wishlist-secret")

from fastapi.testclient import TestClient

import main
import session_auth
from services import wishlist as wishlist_service


class FakeResponse:
    def __init__(self, data):
        self.data = data


class FakeWishlistQuery:
    def __init__(self, rows: list[dict]):
        self._rows = rows
        self._op = "select"
        self._filters: list[tuple[str, object]] = []
        self._orders: list[tuple[str, bool]] = []
        self._limit: int | None = None
        self._payload: dict | None = None

    def select(self, *_args, **_kwargs):
        self._op = "select"
        return self

    def insert(self, payload: dict):
        self._op = "insert"
        self._payload = dict(payload)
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

    def order(self, col: str, desc: bool = False):
        self._orders.append((col, desc))
        return self

    def limit(self, n: int):
        self._limit = n
        return self

    def _matches(self, row: dict) -> bool:
        return all(row.get(k) == v for k, v in self._filters)

    def execute(self) -> FakeResponse:
        if self._op == "insert":
            assert self._payload is not None
            row = {"id": str(uuid.uuid4()), **self._payload}
            self._rows.append(row)
            return FakeResponse([dict(row)])

        if self._op == "select":
            matched = [dict(r) for r in self._rows if self._matches(r)]
            for col, desc in reversed(self._orders):
                matched.sort(key=lambda r: r.get(col), reverse=desc)
            if self._limit is not None:
                matched = matched[: self._limit]
            return FakeResponse(matched)

        if self._op == "update":
            assert self._payload is not None
            updated = []
            for row in self._rows:
                if self._matches(row):
                    row.update(self._payload)
                    updated.append(dict(row))
            return FakeResponse(updated)

        if self._op == "delete":
            kept = []
            removed = []
            for row in self._rows:
                if self._matches(row):
                    removed.append(dict(row))
                else:
                    kept.append(row)
            self._rows[:] = kept
            return FakeResponse(removed)

        raise AssertionError(f"Unsupported op {self._op}")


class FakeSupabase:
    def __init__(self):
        self.rows: list[dict] = []

    def table(self, name: str):
        assert name == "wishlist_items"
        return FakeWishlistQuery(self.rows)


class WishlistApiTests(unittest.TestCase):
    def setUp(self):
        self.fake_db = FakeSupabase()
        self.client = TestClient(main.app)
        self.ansh_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('ansh')}"
        }
        self.anisha_headers = {
            "Authorization": f"Bearer {session_auth.create_session_token('anisha')}"
        }
        self._p1 = patch.object(
            wishlist_service, "is_supabase_configured", return_value=True
        )
        self._p2 = patch.object(
            wishlist_service, "get_supabase_client", return_value=self.fake_db
        )
        self._p1.start()
        self._p2.start()

    def tearDown(self):
        self._p1.stop()
        self._p2.stop()

    def test_requires_auth(self):
        res = self.client.get("/api/wishlist")
        self.assertEqual(res.status_code, 401)

    def test_full_crud_and_anti_spoiler_isolation(self):
        # Ansh adds an item with a bare domain URL
        res = self.client.post(
            "/api/wishlist",
            headers=self.ansh_headers,
            json={
                "title": "Matcha whisk set",
                "url": "example.com/whisk",
                "price": "$40",
                "notes": "Ceramic bowl included",
                "priority": "high",
            },
        )
        self.assertEqual(res.status_code, 201)
        ansh_item = res.json()
        self.assertEqual(ansh_item["owner_slug"], "ansh")
        self.assertEqual(ansh_item["url"], "https://example.com/whisk")
        self.assertIsNone(ansh_item["purchased"])

        # Anisha adds an item
        res = self.client.post(
            "/api/wishlist",
            headers=self.anisha_headers,
            json={"title": "Silk pillowcase", "priority": "medium"},
        )
        self.assertEqual(res.status_code, 201)
        anisha_item = res.json()

        # Anisha views overview: sees Ansh's item in partner with purchased=False
        ov_anisha = self.client.get("/api/wishlist", headers=self.anisha_headers).json()
        self.assertEqual(len(ov_anisha["mine"]), 1)
        self.assertEqual(len(ov_anisha["partner"]), 1)
        self.assertIsNone(ov_anisha["mine"][0]["purchased"])
        self.assertIs(ov_anisha["partner"][0]["purchased"], False)

        # Anisha cannot edit or delete Ansh's item
        self.assertEqual(
            self.client.patch(
                f"/api/wishlist/{ansh_item['id']}",
                headers=self.anisha_headers,
                json={"title": "Hacked"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/wishlist/{ansh_item['id']}",
                headers=self.anisha_headers,
            ).status_code,
            403,
        )

        # Anisha secretly marks Ansh's item as purchased
        purch = self.client.patch(
            f"/api/wishlist/{ansh_item['id']}/purchased",
            headers=self.anisha_headers,
            json={"purchased": True},
        )
        self.assertEqual(purch.status_code, 200)
        self.assertIs(purch.json()["purchased"], True)
        self.assertIsNotNone(purch.json()["purchased_at"])

        # Ansh CANNOT mark his own item purchased (403)
        self.assertEqual(
            self.client.patch(
                f"/api/wishlist/{ansh_item['id']}/purchased",
                headers=self.ansh_headers,
                json={"purchased": False},
            ).status_code,
            403,
        )

        # Ansh views his own wishlist: purchased MUST stay hidden (None)
        ov_ansh = self.client.get("/api/wishlist", headers=self.ansh_headers).json()
        self.assertEqual(ov_ansh["mine"][0]["id"], ansh_item["id"])
        self.assertIsNone(ov_ansh["mine"][0]["purchased"])
        self.assertIsNone(ov_ansh["mine"][0]["purchased_at"])

        # Ansh updates his own item (including clearing url/price to null and marking received)
        upd = self.client.patch(
            f"/api/wishlist/{ansh_item['id']}",
            headers=self.ansh_headers,
            json={
                "title": "Bamboo matcha whisk set",
                "url": "",
                "received": True,
            },
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["title"], "Bamboo matcha whisk set")
        self.assertIsNone(upd.json()["url"])
        self.assertTrue(upd.json()["received"])
        self.assertIsNone(upd.json()["purchased"])

        # Anisha deletes her own item
        self.assertEqual(
            self.client.delete(
                f"/api/wishlist/{anisha_item['id']}",
                headers=self.anisha_headers,
            ).status_code,
            204,
        )

    def test_rejects_unsafe_url_schemes(self):
        res = self.client.post(
            "/api/wishlist",
            headers=self.ansh_headers,
            json={"title": "Bad link", "url": "javascript:alert(1)"},
        )
        self.assertEqual(res.status_code, 400)


if __name__ == "__main__":
    unittest.main()
