"""Daily shared intellectual read service (Phase 1)."""

from __future__ import annotations

import asyncio
from concurrent.futures import ThreadPoolExecutor
import logging
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from services import players as players_service
from services import read_curator
from supabase_connection import (
    get_supabase_client,
    is_missing_table_error,
    is_supabase_configured,
)

logger = logging.getLogger(__name__)

DEFAULT_TIMEZONE = "America/Los_Angeles"
ROLLOVER_HOUR_LOCAL = 6  # Daily read refreshes at 6:00 AM LA time
MAX_SWAPS_PER_DAY = 2
CANDIDATE_EVICTION_DAYS = 14
ROLLING_WINDOW_DAYS = 3
LONGFORM_WINDOW_DAYS = 7
MAX_CANDIDATES_FOR_CURATION = 60


def get_preferences() -> dict[str, Any]:
    default = {"timezone": DEFAULT_TIMEZONE, "weekend_longform": True}
    if not is_supabase_configured():
        return default
    supabase = get_supabase_client()
    try:
        resp = (
            supabase.table("reading_preferences")
            .select("*")
            .eq("id", 1)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return default
        raise
    rows = resp.data or []
    if not rows:
        return default
    return {
        "timezone": rows[0].get("timezone") or DEFAULT_TIMEZONE,
        "weekend_longform": bool(rows[0].get("weekend_longform", True)),
    }


def _today_in_tz(tz_name: str, now_utc: datetime | None = None) -> date:
    try:
        tz = ZoneInfo(tz_name)
    except Exception:
        tz = ZoneInfo(DEFAULT_TIMEZONE)
    current = (now_utc or datetime.now(timezone.utc)).astimezone(tz)
    # Shift by 6 hours so 12:00 AM–5:59 AM still belongs to the previous day's pick
    return (current - timedelta(hours=ROLLOVER_HOUR_LOCAL)).date()


def _evict_stale_unused_candidates() -> int:
    """Delete unused candidates older than 14 days while keeping all used_in_daily rows forever."""
    supabase = get_supabase_client()
    cutoff = (
        datetime.now(timezone.utc) - timedelta(days=CANDIDATE_EVICTION_DAYS)
    ).isoformat()
    resp = (
        supabase.table("article_candidates")
        .delete()
        .eq("used_in_daily", False)
        .lt("ingested_at", cutoff)
        .execute()
    )
    return len(resp.data or [])


def _get_enabled_sources() -> list[dict[str, Any]]:
    supabase = get_supabase_client()
    resp = (
        supabase.table("article_sources")
        .select("*")
        .eq("enabled", True)
        .execute()
    )
    return resp.data or []


def _get_active_interests() -> list[dict[str, Any]]:
    supabase = get_supabase_client()
    resp = (
        supabase.table("reading_interests")
        .select("*")
        .eq("active", True)
        .order("weight", desc=True)
        .execute()
    )
    return resp.data or []


def _get_recent_daily_sources(days: int = 3) -> list[str]:
    supabase = get_supabase_client()
    resp = (
        supabase.table("daily_reads")
        .select("read_date, article_candidates(source_name)")
        .order("read_date", desc=True)
        .limit(days)
        .execute()
    )
    sources: list[str] = []
    for row in resp.data or []:
        art = row.get("article_candidates")
        if isinstance(art, list):
            art = art[0] if art else None
        if isinstance(art, dict) and art.get("source_name"):
            sources.append(art["source_name"])
    return sources


def _get_recent_rated_titles(limit: int = 10) -> list[dict[str, Any]]:
    """Return recent article titles and numeric ratings for curation context."""
    supabase = get_supabase_client()
    resp = (
        supabase.table("daily_reads")
        .select(
            "id, read_date, article_candidates(title, source_name), "
            "daily_read_responses(rating)"
        )
        .order("read_date", desc=True)
        .limit(limit * 2)
        .execute()
    )
    out: list[dict[str, Any]] = []
    for row in resp.data or []:
        responses = row.get("daily_read_responses") or []
        ratings = [r["rating"] for r in responses if r.get("rating") is not None]
        if not ratings:
            continue
        art = row.get("article_candidates")
        if isinstance(art, list):
            art = art[0] if art else None
        if not isinstance(art, dict):
            continue
        out.append(
            {
                "title": art.get("title", ""),
                "source_name": art.get("source_name", ""),
                "avg_rating": sum(ratings) / len(ratings),
            }
        )
        if len(out) >= limit:
            break
    return out


def _ingest_fresh_candidates(sources: list[dict[str, Any]]) -> int:
    """Fetch RSS/Atom feeds in parallel and upsert new candidates (last 14 days only)."""
    if not sources:
        return 0

    try:
        items = asyncio.run(read_curator.fetch_all_feeds(sources))
    except RuntimeError:
        # Already inside an event loop — run in a new loop via helper
        loop = asyncio.new_event_loop()
        try:
            items = loop.run_until_complete(read_curator.fetch_all_feeds(sources))
        finally:
            loop.close()

    if not items:
        return 0

    cutoff = datetime.now(timezone.utc) - timedelta(days=CANDIDATE_EVICTION_DAYS)
    now_iso = datetime.now(timezone.utc).isoformat()
    to_upsert: list[dict[str, Any]] = []

    for item in items:
        pub_raw = item.get("published_at")
        if pub_raw:
            pub_dt = read_curator._parse_date(pub_raw)
            if pub_dt and pub_dt < cutoff:
                continue
        to_upsert.append(
            {
                "url": item["url"],
                "title": item["title"],
                "author": item.get("author"),
                "source_name": item["source_name"],
                "published_at": pub_raw or now_iso,
                "excerpt": item.get("excerpt"),
                "image_url": item.get("image_url"),
                "matched_topics": item.get("matched_topics") or [],
                "paywall_flag": bool(item.get("paywall_flag", False)),
                "ingested_at": now_iso,
            }
        )

    if not to_upsert:
        return 0

    supabase = get_supabase_client()
    # Upsert ignoring duplicates so we never overwrite used_in_daily or read_time_mins
    resp = (
        supabase.table("article_candidates")
        .upsert(to_upsert, on_conflict="url", ignore_duplicates=True)
        .execute()
    )
    return len(resp.data or [])


def _select_candidate_pool(source_tiers: dict[str, str]) -> list[dict[str, Any]]:
    """Gather up to 60 unused candidates from the rolling 3-day window (7d for longform, auto-widening if thin)."""
    supabase = get_supabase_client()
    now = datetime.now(timezone.utc)

    resp = (
        supabase.table("article_candidates")
        .select("*")
        .eq("used_in_daily", False)
        .eq("paywall_flag", False)
        .order("published_at", desc=True)
        .limit(180)
        .execute()
    )
    all_unused = resp.data or []
    if not all_unused:
        return []

    three_days_ago = now - timedelta(days=ROLLING_WINDOW_DAYS)
    seven_days_ago = now - timedelta(days=LONGFORM_WINDOW_DAYS)

    primary: list[dict[str, Any]] = []
    for c in all_unused:
        pub = read_curator._parse_date(c.get("published_at")) or read_curator._parse_date(
            c.get("ingested_at")
        )
        if not pub:
            continue
        tier = source_tiers.get(c.get("source_name", ""), "medium")
        cutoff = seven_days_ago if tier == "longform" else three_days_ago
        if pub >= cutoff:
            primary.append(c)

    if len(primary) >= 15:
        return primary[:MAX_CANDIDATES_FOR_CURATION]

    # Widen to 7 days across all sources if quiet weekend/holiday
    wider = [
        c
        for c in all_unused
        if (
            read_curator._parse_date(c.get("published_at"))
            or read_curator._parse_date(c.get("ingested_at"))
            or now
        )
        >= seven_days_ago
    ]
    if len(wider) >= 10:
        return wider[:MAX_CANDIDATES_FOR_CURATION]

    return all_unused[:MAX_CANDIDATES_FOR_CURATION]


def _prewarm_one_candidate(
    cand: dict[str, Any], matched_topics: list[str]
) -> dict[str, Any]:
    """Fetch HTML, check paywall, and generate Stage 2 prompts for a single candidate (thread-safe)."""
    details = read_curator.fetch_article_details(cand["url"])
    if details["paywalled"]:
        return {"cand": cand, "paywalled": True, "patch": {"paywall_flag": True}}

    patch: dict[str, Any] = {}
    enriched = dict(cand)
    if details["read_time_mins"]:
        patch["read_time_mins"] = details["read_time_mins"]
        enriched["read_time_mins"] = details["read_time_mins"]
    if details["image_url"] and not enriched.get("image_url"):
        patch["image_url"] = details["image_url"]
        enriched["image_url"] = details["image_url"]
    if matched_topics:
        patch["matched_topics"] = matched_topics
        enriched["matched_topics"] = matched_topics

    stage2 = read_curator.generate_prompts_stage2(
        enriched, details["text"], matched_topics
    )
    return {
        "cand": enriched,
        "paywalled": False,
        "patch": patch,
        "why_picked": stage2["why_picked"],
        "discussion_prompts": stage2["discussion_prompts"],
    }


def _prewarm_candidates_parallel(
    ordered_candidates: list[dict[str, Any]],
    winner_topics: list[str],
    active_topics: list[str],
) -> list[dict[str, Any]]:
    """Pre-warm winner + runner-ups concurrently so swapping later is instant (0 external calls)."""
    if not ordered_candidates:
        return []

    supabase = get_supabase_client()
    topics_list = [
        winner_topics if i == 0 and winner_topics else read_curator._match_topics_heuristic(c, active_topics)
        for i, c in enumerate(ordered_candidates)
    ]

    with ThreadPoolExecutor(max_workers=min(3, len(ordered_candidates))) as pool:
        futures = [
            pool.submit(_prewarm_one_candidate, cand, topics)
            for cand, topics in zip(ordered_candidates, topics_list)
        ]
        results = [f.result() for f in futures]

    ready: list[dict[str, Any]] = []
    for res in results:
        cand_id = res["cand"]["id"]
        if res.get("patch"):
            supabase.table("article_candidates").update(res["patch"]).eq(
                "id", cand_id
            ).execute()
        if not res["paywalled"]:
            ready.append(res)

    if not ready:
        # All candidates flagged paywall; gracefully fall back to first candidate
        first = ordered_candidates[0]
        fb = read_curator.fallback_prompts(first, winner_topics)
        ready.append(
            {
                "cand": first,
                "why_picked": fb["why_picked"],
                "discussion_prompts": fb["discussion_prompts"],
            }
        )
    return ready


def run_daily_curation(target_date: str | None = None) -> dict[str, Any]:
    """Run daily 14-day eviction, RSS ingest, and 2-stage curation for target_date (LA time)."""
    if not is_supabase_configured():
        raise RuntimeError("Supabase is not configured")

    prefs = get_preferences()
    tz_name = prefs["timezone"]
    today_date = (
        date.fromisoformat(target_date) if target_date else _today_in_tz(tz_name)
    )
    read_date_str = today_date.isoformat()

    evicted_count = _evict_stale_unused_candidates()

    supabase = get_supabase_client()
    existing = (
        supabase.table("daily_reads")
        .select("*")
        .eq("read_date", read_date_str)
        .limit(1)
        .execute()
    )
    if existing.data:
        return {
            "status": "already_exists",
            "read_date": read_date_str,
            "daily_read_id": existing.data[0]["id"],
            "evicted_candidates": evicted_count,
        }

    sources = _get_enabled_sources()
    source_tiers = {s["name"]: s.get("length_tier", "medium") for s in sources}
    ingested_count = _ingest_fresh_candidates(sources)

    pool = _select_candidate_pool(source_tiers)
    if not pool:
        raise RuntimeError("No candidate articles could be fetched from enabled feeds.")

    interests = _get_active_interests()
    recent_sources = _get_recent_daily_sources(days=3)
    recent_feedback = _get_recent_rated_titles(limit=10)
    is_weekend = prefs["weekend_longform"] and today_date.weekday() >= 5

    stage1 = read_curator.curate_pick_stage1(
        pool, interests, recent_feedback, recent_sources, source_tiers, is_weekend
    )

    by_id = {c["id"]: c for c in pool}
    ordered_ids = [stage1["winner_id"], *stage1["runner_up_ids"]]
    ordered_cands = [by_id[cid] for cid in ordered_ids if cid in by_id]
    if not ordered_cands:
        ordered_cands = pool[:3]

    active_topics = [i["topic"] for i in interests if i.get("active", True)]
    prewarmed = _prewarm_candidates_parallel(
        ordered_cands, stage1.get("matched_topics") or [], active_topics
    )
    winner_entry = prewarmed[0]
    chosen = winner_entry["cand"]
    all_entries = prewarmed[:3]
    remaining_runner_ups = [b["cand"]["id"] for b in all_entries[1:]]
    # Store ALL pre-warmed picks [pick0, pick1, pick2] so players can switch back & forth / undo swaps in 0ms
    runner_ups_data = [
        {
            "article_id": entry["cand"]["id"],
            "why_picked": entry["why_picked"],
            "discussion_prompts": entry["discussion_prompts"],
        }
        for entry in all_entries
    ]

    # Mark winning candidate used_in_daily = true and save curation_score
    supabase.table("article_candidates").update(
        {
            "used_in_daily": True,
            "curation_score": stage1.get("curation_score"),
            "matched_topics": stage1.get("matched_topics") or chosen.get("matched_topics") or [],
        }
    ).eq("id", chosen["id"]).execute()

    # Atomic upsert on read_date so concurrent cron / first-visit triggers never collide
    insert_resp = (
        supabase.table("daily_reads")
        .upsert(
            {
                "read_date": read_date_str,
                "article_id": chosen["id"],
                "why_picked": winner_entry["why_picked"],
                "discussion_prompts": winner_entry["discussion_prompts"],
                "runner_up_ids": remaining_runner_ups,
                "runner_ups_data": runner_ups_data,
                "swapped_count": 0,
                "picked_by": "curator",
            },
            on_conflict="read_date",
            ignore_duplicates=True,
        )
        .execute()
    )

    daily_id = insert_resp.data[0]["id"] if insert_resp.data else None
    return {
        "status": "created",
        "read_date": read_date_str,
        "daily_read_id": daily_id,
        "article_title": chosen["title"],
        "source_name": chosen["source_name"],
        "pool_size": len(pool),
        "ingested_candidates": ingested_count,
        "evicted_candidates": evicted_count,
        "used_llm": stage1.get("used_llm", False),
    }


def _compute_streak(today_date: date) -> int:
    supabase = get_supabase_client()
    resp = (
        supabase.table("daily_reads")
        .select("read_date, daily_read_responses(player_id, is_read)")
        .order("read_date", desc=True)
        .limit(90)
        .execute()
    )
    both_read_dates: set[date] = set()
    for row in resp.data or []:
        responses = row.get("daily_read_responses") or []
        read_players = {r["player_id"] for r in responses if r.get("is_read")}
        if len(read_players) >= 2:
            both_read_dates.add(date.fromisoformat(str(row["read_date"])[:10]))

    if not both_read_dates:
        return 0

    # Streak counts consecutively back from today (or yesterday if today isn't both-read yet)
    cursor = today_date if today_date in both_read_dates else today_date - timedelta(days=1)
    streak = 0
    while cursor in both_read_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def _format_player_response(
    player: dict[str, Any],
    resp_row: dict[str, Any] | None,
) -> dict[str, Any]:
    return {
        "player": players_service.public_player(player),
        "is_read": bool((resp_row or {}).get("is_read", False)),
        "read_at": (resp_row or {}).get("read_at"),
        "rating": (resp_row or {}).get("rating"),
    }


def _build_read_payload(
    row: dict[str, Any],
    viewer_slug: str,
    player_map: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    by_slug = {p["slug"]: p for p in player_map.values()}
    viewer = by_slug.get(viewer_slug)
    partner_slug = "anisha" if viewer_slug == "ansh" else "ansh"
    partner = by_slug.get(partner_slug)
    if not viewer or not partner:
        raise ValueError("Players not configured")

    art = row.get("article_candidates")
    if isinstance(art, list):
        art = art[0] if art else None
    if not isinstance(art, dict):
        raise RuntimeError("Daily read article missing")

    responses = row.get("daily_read_responses") or []
    resp_by_pid = {r["player_id"]: r for r in responses}
    viewer_resp = resp_by_pid.get(viewer["id"])
    partner_resp = resp_by_pid.get(partner["id"])

    your_formatted = _format_player_response(viewer, viewer_resp)
    partner_formatted = _format_player_response(partner, partner_resp)

    prompts = row.get("discussion_prompts") or []
    if not isinstance(prompts, list):
        prompts = []

    return {
        "id": row["id"],
        "read_date": str(row["read_date"])[:10],
        "article": {
            "id": art["id"],
            "url": art["url"],
            "title": art["title"],
            "author": art.get("author"),
            "source_name": art["source_name"],
            "published_at": art.get("published_at"),
            "excerpt": art.get("excerpt"),
            "image_url": art.get("image_url"),
            "read_time_mins": art.get("read_time_mins"),
            "matched_topics": list(art.get("matched_topics") or []),
        },
        "why_picked": row.get("why_picked"),
        "discussion_prompts": [str(p) for p in prompts],
        "your_response": your_formatted,
        "partner_response": partner_formatted,
        "both_read": bool(your_formatted["is_read"] and partner_formatted["is_read"]),
    }


def _format_article(art: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": art["id"],
        "url": art["url"],
        "title": art["title"],
        "author": art.get("author"),
        "source_name": art["source_name"],
        "published_at": art.get("published_at"),
        "excerpt": art.get("excerpt"),
        "image_url": art.get("image_url"),
        "read_time_mins": art.get("read_time_mins"),
        "matched_topics": list(art.get("matched_topics") or []),
    }


def _load_daily_picks(row: dict[str, Any]) -> tuple[list[dict[str, Any]], int]:
    """Return (all pre-warmed picks for today [pick0, pick1, pick2], active_pick_index)."""
    raw_data = [
        entry
        for entry in (row.get("runner_ups_data") or [])
        if isinstance(entry, dict) and entry.get("article_id")
    ]
    current_article_id = row["article_id"]

    # Build ordered list of pick descriptors (handles both new full-list format and older rows)
    ordered_descriptors: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    if raw_data and any(e["article_id"] == current_article_id for e in raw_data):
        for entry in raw_data:
            aid = entry["article_id"]
            if aid not in seen_ids:
                seen_ids.add(aid)
                ordered_descriptors.append(entry)
    else:
        # Older row: include current article first, then any stored runner-ups
        seen_ids.add(current_article_id)
        ordered_descriptors.append(
            {
                "article_id": current_article_id,
                "why_picked": row.get("why_picked"),
                "discussion_prompts": row.get("discussion_prompts") or [],
            }
        )
        for entry in raw_data:
            aid = entry["article_id"]
            if aid not in seen_ids:
                seen_ids.add(aid)
                ordered_descriptors.append(entry)
        for rid in row.get("runner_up_ids") or []:
            if rid not in seen_ids:
                seen_ids.add(rid)
                ordered_descriptors.append({"article_id": rid})

    all_ids = [d["article_id"] for d in ordered_descriptors]
    if not all_ids:
        return [], 0

    supabase = get_supabase_client()
    resp = (
        supabase.table("article_candidates")
        .select("*")
        .in_("id", all_ids)
        .execute()
    )
    by_id = {c["id"]: c for c in (resp.data or [])}

    picks: list[dict[str, Any]] = []
    active_index = 0
    for desc in ordered_descriptors:
        art = by_id.get(desc["article_id"])
        if not art:
            continue
        if art["id"] == current_article_id:
            active_index = len(picks)
        why = desc.get("why_picked") or art.get("excerpt")
        prompts = desc.get("discussion_prompts")
        if not isinstance(prompts, list) or not prompts:
            prompts = read_curator.fallback_prompts(
                art, list(art.get("matched_topics") or [])
            )["discussion_prompts"]
        picks.append(
            {
                "article": _format_article(art),
                "why_picked": why,
                "discussion_prompts": [str(p) for p in prompts],
            }
        )
    return picks, active_index


def _swap_status(
    row: dict[str, Any], total_picks: int | None = None
) -> tuple[bool, int, str | None]:
    if total_picks is None:
        raw_data = [
            e for e in (row.get("runner_ups_data") or []) if isinstance(e, dict) and e.get("article_id")
        ]
        if raw_data and any(e["article_id"] == row.get("article_id") for e in raw_data):
            total_picks = len(raw_data)
        else:
            total_picks = 1 + len(row.get("runner_up_ids") or [])

    responses = row.get("daily_read_responses") or []
    any_interaction = any(
        r.get("is_read") or r.get("rating") is not None
        for r in responses
    )
    if any_interaction:
        return False, 0, "Switching picks locks once either of you marks read or rates it."
    if total_picks <= 1:
        return False, 0, "No other picks available for today."
    return True, total_picks - 1, None


def get_today_read(viewer_slug: str) -> dict[str, Any] | None:
    if not is_supabase_configured():
        return None
    prefs = get_preferences()
    tz_name = prefs["timezone"]
    today_date = _today_in_tz(tz_name)
    today_str = today_date.isoformat()

    supabase = get_supabase_client()
    try:
        resp = (
            supabase.table("daily_reads")
            .select("*, article_candidates(*), daily_read_responses(*)")
            .eq("read_date", today_str)
            .limit(1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return None
        raise

    rows = resp.data or []
    if not rows:
        # Lazy on-demand safety net if cron hasn't run yet (e.g. local dev)
        run_daily_curation(target_date=today_str)
        resp = (
            supabase.table("daily_reads")
            .select("*, article_candidates(*), daily_read_responses(*)")
            .eq("read_date", today_str)
            .limit(1)
            .execute()
        )
        rows = resp.data or []
        if not rows:
            return None

    row = rows[0]
    player_map = {p["id"]: p for p in players_service.get_all_players()}
    base = _build_read_payload(row, viewer_slug, player_map)
    daily_picks, active_pick_index = _load_daily_picks(row)
    can_swap, swaps_remaining, swap_reason = _swap_status(row, len(daily_picks))
    backup_picks = [p for i, p in enumerate(daily_picks) if i != active_pick_index] if can_swap else []

    return {
        **base,
        "daily_picks": daily_picks if can_swap else [daily_picks[active_pick_index]] if daily_picks else [],
        "active_pick_index": active_pick_index if can_swap else 0,
        "backup_picks": backup_picks,
        "swapped_count": int(row.get("swapped_count") or 0),
        "swaps_remaining": swaps_remaining,
        "can_swap": can_swap,
        "swap_locked_reason": swap_reason,
        "streak": _compute_streak(today_date),
        "timezone": tz_name,
    }


def toggle_read(
    daily_read_id: str, player_slug: str, is_read: bool | None = None
) -> dict[str, Any]:
    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    supabase = get_supabase_client()
    existing_resp = (
        supabase.table("daily_read_responses")
        .select("*")
        .eq("daily_read_id", daily_read_id)
        .eq("player_id", player["id"])
        .limit(1)
        .execute()
    )
    current = existing_resp.data[0] if existing_resp.data else None
    next_is_read = (not bool(current.get("is_read"))) if (is_read is None and current) else (True if is_read is None else bool(is_read))
    now_iso = datetime.now(timezone.utc).isoformat()

    payload = {
        "daily_read_id": daily_read_id,
        "player_id": player["id"],
        "is_read": next_is_read,
        "read_at": now_iso if next_is_read else None,
        "rating": (current or {}).get("rating"),
        "updated_at": now_iso,
    }
    supabase.table("daily_read_responses").upsert(
        payload, on_conflict="daily_read_id,player_id"
    ).execute()

    detail = get_today_read(player_slug)
    if not detail:
        raise RuntimeError("Failed to reload daily read")
    return detail


def _adjust_interest_weights(topics: list[str], delta: float) -> None:
    if not topics or delta == 0.0:
        return
    supabase = get_supabase_client()
    resp = (
        supabase.table("reading_interests")
        .select("id, topic, weight")
        .in_("topic", topics)
        .execute()
    )
    for row in resp.data or []:
        new_weight = max(0.2, min(3.0, round(float(row["weight"]) + delta, 3)))
        supabase.table("reading_interests").update({"weight": new_weight}).eq(
            "id", row["id"]
        ).execute()


def save_response(
    daily_read_id: str,
    player_slug: str,
    *,
    rating: int,
) -> dict[str, Any]:
    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise ValueError("Unknown player")

    supabase = get_supabase_client()
    dr_resp = (
        supabase.table("daily_reads")
        .select("id, article_candidates(matched_topics)")
        .eq("id", daily_read_id)
        .limit(1)
        .execute()
    )
    if not dr_resp.data:
        raise ValueError("Daily read not found")

    art = dr_resp.data[0].get("article_candidates")
    if isinstance(art, list):
        art = art[0] if art else None
    matched_topics = list((art or {}).get("matched_topics") or [])

    existing_resp = (
        supabase.table("daily_read_responses")
        .select("*")
        .eq("daily_read_id", daily_read_id)
        .eq("player_id", player["id"])
        .limit(1)
        .execute()
    )
    current = existing_resp.data[0] if existing_resp.data else {}
    now_iso = datetime.now(timezone.utc).isoformat()
    old_rating = current.get("rating")

    payload: dict[str, Any] = {
        "daily_read_id": daily_read_id,
        "player_id": player["id"],
        "is_read": True,
        "read_at": current.get("read_at") or now_iso,
        "rating": rating,
        "updated_at": now_iso,
    }

    supabase.table("daily_read_responses").upsert(
        payload, on_conflict="daily_read_id,player_id"
    ).execute()

    if rating != old_rating:
        prev_val = int(old_rating) if old_rating is not None else 0
        delta = (int(rating) - prev_val) * 0.15
        _adjust_interest_weights(matched_topics, delta)

    detail = get_today_read(player_slug)
    if not detail:
        raise RuntimeError("Failed to reload daily read")
    return detail


def select_today_pick(viewer_slug: str, target_index: int | None = None) -> dict[str, Any]:
    """Switch today's active pick to any pre-warmed pick index (0..N-1), allowing instant swap & undo."""
    prefs = get_preferences()
    today_str = _today_in_tz(prefs["timezone"]).isoformat()
    supabase = get_supabase_client()

    resp = (
        supabase.table("daily_reads")
        .select("*, daily_read_responses(*)")
        .eq("read_date", today_str)
        .limit(1)
        .execute()
    )
    if not resp.data:
        raise ValueError("No daily read found for today")

    row = resp.data[0]
    daily_picks, current_index = _load_daily_picks(row)
    can_swap, _, reason = _swap_status(row, len(daily_picks))
    if not can_swap:
        raise PermissionError(reason or "Cannot switch today's pick")

    if target_index is None:
        target_index = (current_index + 1) % len(daily_picks)

    if target_index < 0 or target_index >= len(daily_picks):
        raise ValueError("Invalid pick index")

    if target_index == current_index:
        detail = get_today_read(viewer_slug)
        if not detail:
            raise RuntimeError("Failed to reload daily read")
        return detail

    chosen_pick = daily_picks[target_index]
    chosen_id = chosen_pick["article"]["id"]
    prev_article_id = row["article_id"]

    # Ensure runner_ups_data persists all picks so switching back (undo) is always instant
    normalized_data = [
        {
            "article_id": p["article"]["id"],
            "why_picked": p["why_picked"],
            "discussion_prompts": p["discussion_prompts"],
        }
        for p in daily_picks
    ]

    supabase.table("daily_reads").update(
        {
            "article_id": chosen_id,
            "why_picked": chosen_pick["why_picked"],
            "discussion_prompts": chosen_pick["discussion_prompts"],
            "runner_ups_data": normalized_data,
            "swapped_count": target_index,
            "picked_by": viewer_slug,
        }
    ).eq("id", row["id"]).execute()

    # Keep used_in_daily accurate: mark active pick used, free previous if unused elsewhere
    supabase.table("article_candidates").update({"used_in_daily": True}).eq(
        "id", chosen_id
    ).execute()
    if prev_article_id and prev_article_id != chosen_id:
        supabase.table("article_candidates").update({"used_in_daily": False}).eq(
            "id", prev_article_id
        ).execute()

    detail = get_today_read(viewer_slug)
    if not detail:
        raise RuntimeError("Failed to reload daily read")
    return detail


def swap_today_read(viewer_slug: str) -> dict[str, Any]:
    return select_today_pick(viewer_slug, target_index=None)


def list_archive(
    viewer_slug: str, *, limit: int = 30, offset: int = 0
) -> list[dict[str, Any]]:
    if not is_supabase_configured():
        return []
    supabase = get_supabase_client()
    try:
        resp = (
            supabase.table("daily_reads")
            .select("*, article_candidates(*), daily_read_responses(*)")
            .order("read_date", desc=True)
            .range(offset, offset + limit - 1)
            .execute()
        )
    except Exception as exc:
        if is_missing_table_error(exc):
            return []
        raise

    player_map = {p["id"]: p for p in players_service.get_all_players()}
    return [
        _build_read_payload(row, viewer_slug, player_map)
        for row in (resp.data or [])
    ]
