---
name: pylance-types
description: Satisfy Pylance/Pyright and TypeScript strict checks before finishing Python or TypeScript edits. Use when writing backend/frontend code, fixing type errors, using os.getenv, catching exceptions, or when the user mentions Pylance, Pyright, type errors, or reportAttributeAccessIssue.
---

# Pylance & Type Safety

## Before marking work done

After editing Python or TypeScript files:

1. Run **ReadLints** on every file you changed
2. Fix all Pylance/Pyright/TS diagnostics you introduced
3. Do not ship code that relies on `# type: ignore` unless no clean fix exists — document why

## React Query persisted cache

Favorites/contacts/analyses use `@tanstack/react-query-persist-client` + `localStorage` (`lib/query-client.ts`, `app/providers/QueryProvider.tsx`).

- Use `useInitialQueryLoading(isPending, data !== undefined)` — not raw `isLoading` — so reload shows persisted data instantly
- Do not block favorites UI on contacts loading
- Bump `PERSIST_CACHE_BUSTER` in `lib/query-client.ts` when persisted query shape changes
- `shouldDehydrateQuery` must require `query.state.status === 'success'` — never persist pending queries (causes CancelledError with optimistic mutations)

---

## Python patterns

### `os.getenv` returns `str | None`

Pylance flags passing module-level `os.getenv(...)` values to APIs that expect `str`.

```python
# Bad — SUPABASE_URL may be None at type-check time
SUPABASE_URL = os.getenv("SUPABASE_URL")
create_client(SUPABASE_URL, SUPABASE_KEY)

# Good — narrow after guard
def get_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise RuntimeError("Missing env vars")
    url, key = SUPABASE_URL, SUPABASE_KEY
    assert url is not None and key is not None
    return create_client(url, key)
```

Alternatives: read env inside the function after check, or `url = os.environ["SUPABASE_URL"]` when missing must crash at startup.

### Never access custom attrs on bare `Exception`

`Exception` has no `.message`, `.code`, etc. Pylance: `reportAttributeAccessIssue`.

```python
# Bad
def is_api_error(exc: Exception) -> bool:
    return exc.code == "PGRST205"  # unknown on Exception

# Good — isinstance first
from postgrest.exceptions import APIError

def is_missing_table(exc: Exception) -> bool:
    if isinstance(exc, APIError):
        return exc.code == "PGRST205" or (
            exc.message is not None and "Could not find the table" in exc.message
        )
    return "PGRST205" in str(exc)
```

Prefer **importing the real exception class** over `hasattr` + `getattr` on `Exception`.

### Optional parameters and Pydantic

- Use `Optional[T]` / `T | None` consistently with defaults
- After `if x is None: return`, Pylance narrows — use that instead of repeated `x!`

### Module / package name collisions

A folder `db/` shadows `db.py`. Pylance may not catch this; runtime breaks at import. Avoid naming a package the same as an existing module (e.g. use `supabase_connection.py`, not `db/connection.py` next to `db.py`).

---

## TypeScript patterns

- `process.env.NEXT_PUBLIC_*` is `string | undefined` — provide fallback or assert after check
- Prefer typed API helpers in `lib/api.ts` over inline `any`
- After optional props, guard before use: `if (!handleId) return`

---

## Boyfriend Maxxing references

| File | Watch for |
|------|-----------|
| `backend/supabase_connection.py` | env narrowing, `APIError` handling |
| `backend/db.py` | return types (`List[Dict]` vs Pydantic models — convert explicitly) |
| `frontend/lib/api.ts` | union types on `WantItem.category`, fetch headers |
| `frontend/app/hooks/*.ts` | `enabled: !!id`, mutation error types |

---

## Checklist (copy mentally)

- [ ] ReadLints run on changed files
- [ ] No `exc.custom_attr` without `isinstance`
- [ ] No `os.getenv` result passed as `str` without narrowing
- [ ] Dict vs Pydantic model mismatches handled at boundaries
- [ ] No new package/module name collisions
