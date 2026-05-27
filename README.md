# Chess With Girlfriend

A private romantic game hub for Ansh and Anisha — starting with chess that allows unlimited takebacks.

## Stack

- **Frontend:** Next.js 16, Tailwind CSS 4, React Query, [react-chessboard](https://github.com/Clariity/react-chessboard)
- **Backend:** FastAPI, [python-chess](https://python-chess.readthedocs.io/) (authoritative game logic)
- **Database:** Supabase Postgres

## Local development

### 1. Database migration (one-time)

Open the [Supabase SQL Editor](https://supabase.com/dashboard/project/mxbhbgufrvmqyhggaiix/sql/new) and run:

[`scripts/supabase_migration.sql`](scripts/supabase_migration.sql)

Or, if you have the Postgres connection URI:

```bash
DATABASE_URL='postgresql://...' python scripts/run_migration.py
```

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # fill in secrets
uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

**Logins:** Ansh / Anisha with your private passwords (hashed in backend `.env`).

## Deploy on Vercel

See [`DEPLOY.md`](DEPLOY.md) — one GitHub repo, **two Vercel projects** (frontend + backend).

## Project structure

```
chess_w_girlfriend/
├── frontend/     # Next.js app (Vercel project 1)
├── backend/      # FastAPI app (Vercel project 2)
└── scripts/      # Supabase migration SQL
```

## Adding more games later

The hub at `/hub` is built for multiple games. Add a new `game_type` in Supabase, a backend router, and a frontend route under `/`.
