---
name: ship-and-verify
description: >-
  End-to-end test, secret-audit, GitHub push, and Vercel production deployment
  verification workflow for this project (anshandanisha.com + api.anshandanisha.com).
  Use when the user asks to test a feature, upload/push to GitHub, deploy, ship,
  or make sure changes propagated live to the website (especially from mobile).
---

# Ship & Verify (Test → GitHub → Live Vercel)

Autonomous release runbook for **Our Games** (`chess_w_girlfriend`). Runs every
verification step end-to-end without unnecessary back-and-forth and finishes with
a compact, phone-readable status report.

## Project Identifiers

- **Git remote / branch:** `origin/main` (`github.com:anshvijay28/chess_w_girlfriend.git`)
- **Supabase project:** `mxbhbgufrvmqyhggaiix` (`supabase_mcp`)
- **Vercel team:** `team_FmzupStNYiDIFlJXdTRQ8Zqq` (`vercel-plugin_vercel`)
  - **Frontend project:** `anshandanisha` (`prj_9wr9vhVee5TOFIBMsT4qa5i8bbi6`) → `https://anshandanisha.com`
  - **Backend project:** `anshandanisha-api` (`prj_AmBJpo1LE9nT70Lalldp9HKkxmju`) → `https://api.anshandanisha.com`

---

## Step 1: Test Changes Locally

Inspect `git status -s` and `git diff --stat` to see what changed, then run the
matching checks **before** committing:

1. **Frontend changes (`frontend/`):**
   ```bash
   cd frontend && npm run lint && ./node_modules/.bin/tsc --noEmit
   ```
   Fix all ESLint and TypeScript errors before continuing.

2. **Backend changes (`backend/`):**
   - Run targeted Python tests via `./backend/.venv/bin/python` covering every
     modified route, service, or chess/read logic path (e.g., FastAPI
     `TestClient` auth/CRUD checks, `chess_logic` move/undo checks, or module
     import sanity).
   - If new Python packages were added, verify they are declared in **both**
     `backend/requirements.txt` and `backend/pyproject.toml` (Vercel reads
     `pyproject.toml`).

3. **Database schema changes (`scripts/supabase_migration.sql`):**
   - If new tables or columns were added, check live schema with `supabase_mcp`
     `list_tables` (`project_id: "mxbhbgufrvmqyhggaiix"`).
   - Apply any missing DDL via `supabase_mcp` `apply_migration` and include
     `NOTIFY pgrst, 'reload schema';` so PostgREST picks up new columns
     immediately.

---

## Step 2: Pre-Commit Secret & Hygiene Audit

1. Confirm no `.env`, `.env.local`, `.venv`, `node_modules`, or private keys are
   untracked or staged.
2. Scan changed source files for accidentally hardcoded secrets, passwords, or
   tokens:
   ```bash
   git diff -- backend frontend scripts | grep -iE "sb_secret_|PASSWORD_HASH=|\$2b\$12\$|SESSION_SECRET=" || echo "Clean"
   ```
3. Stage **only** the intended feature/fix files (do not blindly `git add -A` if
   unrelated untracked folders exist).

---

## Step 3: Commit & Push to GitHub

1. Commit with a clear, concise subject line (≤ 72 chars) describing the change.
2. Push to `origin main` and record the resulting short commit SHA.
   - Note: If the sandbox blocks `.git/index.lock` or SSH to `github.com`, retry
     the git command outside the sandbox with the same `toolSummary`.

---

## Step 4: Wait For & Verify Vercel Production Propagation

1. Call `vercel-plugin_vercel` `list_deployments` (`limit: 3`,
   `teamId: "team_FmzupStNYiDIFlJXdTRQ8Zqq"`) for:
   - `prj_9wr9vhVee5TOFIBMsT4qa5i8bbi6` (`anshandanisha`) whenever `frontend/`
     changed (or always for full verification).
   - `prj_AmBJpo1LE9nT70Lalldp9HKkxmju` (`anshandanisha-api`) whenever
     `backend/` changed.
2. Locate the production deployment whose `meta.githubCommitSha` matches the
   pushed commit SHA.
3. If any deployment is still `QUEUED`, `INITIALIZING`, or `BUILDING`:
   - Use `schedule` with a 30–40 second one-shot timer (never shell `sleep`) to
     re-check with `get_deployment` until every relevant deployment reaches
     `READY` or `ERROR`.
4. **Confirm success criteria on every relevant deployment:**
   - `readyState === "READY"`
   - `target === "production"`
   - `aliasError === null`
   - Production alias (`anshandanisha.com` / `api.anshandanisha.com`) is present
     in `alias`.
5. **If a deployment fails (`ERROR`):**
   - Inspect deployment events/logs via `vercel-plugin_vercel`
     (`list_deployment_events` / `get_runtime_errors`), fix the build/runtime
     issue, re-run Step 1, push a fix commit, and re-verify until `READY`.

---

## Step 5: Live Production Smoke Check

Once `READY`, verify production is actually serving cleanly:

- Check `https://api.anshandanisha.com/api/health` returns `{"status":"ok"}`
  (if backend changed), or check `vercel-plugin_vercel` `get_runtime_errors` for
  fresh 500s on `anshandanisha` / `anshandanisha-api`.

---

## Step 6: Phone-Friendly Report

Keep the final reply short and easy to scan on a phone screen:

- **Tests:** 1 line (lint, typecheck, backend/DB checks passed)
- **GitHub:** `<short-sha>` on `origin/main`
- **Vercel Live:**
  - Frontend (`anshandanisha.com`): `READY` (`<deployment-id>`)
  - Backend (`api.anshandanisha.com`): `READY` (`<deployment-id>`) *(when deployed)*
- **Ready to test:** 1 line telling the user what to check on their phone.
