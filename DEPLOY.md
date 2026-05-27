# Deploy to Vercel

One GitHub repo → **two Vercel projects** (official pattern for Next.js + FastAPI).

## 1. Push to GitHub

The repo should already be on GitHub after MVP setup.

## 2. Run Supabase migration

In [Supabase SQL Editor](https://supabase.com/dashboard/project/mxbhbgufrvmqyhggaiix/sql/new), run `scripts/supabase_migration.sql`.

## 3. Deploy backend (FastAPI)

1. [vercel.com/new](https://vercel.com/new) → Import the GitHub repo
2. **Project name:** e.g. `chess-w-girlfriend-api`
3. **Root Directory:** `backend`
4. **Framework Preset:** FastAPI (auto-detected via `pyproject.toml`)
5. **Environment variables:**

| Variable | Value |
|----------|-------|
| `SUPABASE_URL` | `https://mxbhbgufrvmqyhggaiix.supabase.co` |
| `SUPABASE_KEY` | Your Supabase secret/service key |
| `SESSION_SECRET` | Long random string (32+ chars) |
| `ANSH_PASSWORD_HASH` | bcrypt hash of Ansh's password |
| `ANISHA_PASSWORD_HASH` | bcrypt hash of Anisha's password |
| `ALLOWED_ORIGINS` | `https://YOUR-FRONTEND.vercel.app,http://localhost:3000` |
| `COOKIE_SECURE` | `true` |

6. Deploy → copy the production URL (e.g. `https://chess-w-girlfriend-api.vercel.app`)

## 4. Deploy frontend (Next.js)

1. Import the **same repo** again as a new Vercel project
2. **Project name:** e.g. `chess-w-girlfriend`
3. **Root Directory:** `frontend`
4. **Environment variables:**

| Variable | Value |
|----------|-------|
| `NEXT_PUBLIC_API_URL` | Backend URL from step 3 |

5. Deploy

## 5. Update backend CORS

After frontend deploys, set `ALLOWED_ORIGINS` on the **backend** project to your exact frontend URL and redeploy backend.

## 6. Generate password hashes (if needed)

```bash
python3 -c "import bcrypt; print(bcrypt.hashpw(b'your-password', bcrypt.gensalt()).decode())"
```

## Notes

- Session cookies use `SameSite=None; Secure` in production (`COOKIE_SECURE=true`)
- Frontend calls API with `credentials: include` for cookie auth
- `NEXT_PUBLIC_API_URL` is baked in at build time — redeploy frontend if backend URL changes
