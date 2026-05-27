---
name: supabase-integration
description: Integrates Supabase auth and Postgres into Boyfriend Maxxing frontend and backend. Use when wiring supabase_client.py, lib/supabase.ts, RLS policies, saved analyses, or user sessions.
---

# Supabase Integration — Boyfriend Maxxing

## Current state (stub)

- `backend/supabase_client.py` — no-op `save_analysis_result`, `get_past_analyses`
- `frontend/lib/supabase.ts` — `export const supabase = null`
- Env vars commented in `.env.example` / `.env.local.example`

## Prerequisites

Coordinate with **system-designer** for schema + RLS before coding.

Suggested tables (draft):

```sql
-- analyses: one row per POST /api/analyze (when user logged in)
-- user_id, contact_label, handle_id, date_range, message_count, summary, wants jsonb, created_at

-- profiles: optional display name, created_at
```

## Backend checklist

1. Add `supabase` to `requirements.txt` (match leetsearch: `supabase==2.27.0` or current)
2. Env: `SUPABASE_URL`, `SUPABASE_KEY` in `backend/.env` (same names as leetsearch)
3. Client in `backend/supabase_connection.py` — follow `.cursor/skills/pylance-types/SKILL.md` for env narrowing
4. Service layer in `backend/services/`; routes call services, not Supabase directly

## Frontend checklist

1. `npm install @supabase/supabase-js` (leetsearch uses `^2.89.0`)
2. Replace `lib/supabase.ts` with real `createClient`
3. Env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. Auth UI: login/signup pages (copy patterns from leetsearch if useful)
5. Pass user JWT to backend OR read analyses directly from Supabase client with RLS

## RLS principles

- Users read/write only `user_id = auth.uid()` rows
- No cross-tenant leakage on `contact` or `handle_id` queries
- Test policies with two test users

## Parallel work split

| Owner | Tasks |
|-------|-------|
| backend-engineer | Schema migrations, server insert, optional auth middleware |
| frontend-engineer | Auth UI, history page, typed Supabase queries |
| system-designer | Schema review, RLS policy doc |

## Do not

- Store raw iMessage text in Supabase without explicit product decision
- Remove local-only mode until product requires cloud
