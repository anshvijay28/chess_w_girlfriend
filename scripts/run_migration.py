#!/usr/bin/env python3
"""Run Supabase migration when DATABASE_URL is set.

Get the connection string from Supabase Dashboard → Project Settings → Database → URI
(use the password you set when creating the project).

Usage:
  DATABASE_URL='postgresql://postgres.[ref]:[password]@...' python scripts/run_migration.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

MIGRATION = Path(__file__).resolve().parent / "supabase_migration.sql"


def main() -> int:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        print("Set DATABASE_URL to your Supabase Postgres connection URI.")
        print(f"Then run: python {Path(__file__).name}")
        print(f"\nOr paste the contents of {MIGRATION} into the Supabase SQL Editor.")
        return 1

    try:
        import psycopg2
    except ImportError:
        print("Install psycopg2-binary in backend venv first.")
        return 1

    sql = MIGRATION.read_text()
    conn = psycopg2.connect(database_url)
    conn.autocommit = True
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
        print("Migration applied successfully.")
    finally:
        conn.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
