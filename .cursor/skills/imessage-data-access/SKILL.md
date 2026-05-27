---
name: imessage-data-access
description: Reads macOS iMessage chat.db and Contacts for Boyfriend Maxxing. Use when editing db.py, contacts.py, message queries, Apple epoch dates, or Full Disk Access errors.
---

# iMessage & Contacts Data Access

## chat.db location

```
~/Library/Messages/chat.db
```

Open read-only: `sqlite3.connect(f"file:{path}?mode=ro", uri=True)`

## Key tables

| Table | Use |
|-------|-----|
| `message` | `text`, `date`, `is_from_me`, `handle_id` |
| `handle` | `id` = phone or email |
| `chat_message_join` | chat ↔ message (not always needed for handle-scoped queries) |

## Apple epoch (critical)

Dates are **nanoseconds since 2001-01-01**, not Unix:

```python
APPLE_EPOCH = datetime(2001, 1, 1)
dt = APPLE_EPOCH + timedelta(seconds=ns / 1e9)
cutoff_ns = int((datetime.now() - timedelta(hours=hours) - APPLE_EPOCH).total_seconds() * 1e9)
```

## Query rules

- Filter: `text IS NOT NULL AND TRIM(text) != ''`
- Time window: `m.date >= ?` with cutoff ns
- Recent N messages: `ORDER BY date DESC LIMIT N` then reverse for chronological LLM input

## macOS Contacts (display names)

Glob: `~/Library/Application Support/AddressBook/Sources/*/AddressBook-v22.abcddb`

- Phones: `ZABCDPHONENUMBER.ZFULLNUMBER` → `ZABCDRECORD` names
- Emails: `ZABCDEMAILADDRESS.ZADDRESS`
- Match phones via digit normalization + last-10 fallback

## Permissions

`PermissionError` / unable to open → **403** with message:

> Grant Full Disk Access to your terminal app in System Settings → Privacy & Security → Full Disk Access

## Constants (lookback.py)

- `MAX_LOOKBACK_HOURS = 17520` (2 years)
- `MAX_RECENT_MESSAGES = 2000`

## LLM handoff

`analysis.py` expects messages as:

```python
{"text": str, "is_from_me": bool, "timestamp": str}  # ISO
```

Partner = `is_from_me == False` in prompts.
