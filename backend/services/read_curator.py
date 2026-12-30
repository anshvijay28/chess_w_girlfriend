"""RSS/Atom ingestion, article verification, and 2-stage Gemini curator with heuristic fallback."""

from __future__ import annotations

import asyncio
import email.utils
import html
import ipaddress
import json
import logging
import os
import re
import socket
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from typing import Any
from urllib.parse import urljoin, urlparse

import httpx

logger = logging.getLogger(__name__)

USER_AGENT = (
    "Mozilla/5.0 (compatible; OurGamesDailyRead/1.0; +https://github.com/chess_w_girlfriend)"
)

GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions"
GEMINI_API_REVISION = "2026-05-20"
GEMINI_MODELS = ("gemini-3.8-flash", "gemini-3.5-flash-lite")

PAYWALL_MARKERS = (
    "this post is for paid subscribers",
    "this post is for paying subscribers",
    "subscribe to continue reading",
    "already a paid subscriber",
    "upgrade to paid",
    "become a paid subscriber to read",
)

TOPIC_KEYWORDS: dict[str, tuple[str, ...]] = {
    "Gen Z & social shifts": (
        "gen z",
        "generation z",
        "young adults",
        "millennials",
        "youth",
        "teens",
        "loneliness",
        "lonely",
        "smartphones",
        "social media",
        "screen time",
        "friendship",
        "friends",
        "birth rate",
        "fertility",
    ),
    "Modern dating & relationships": (
        "dating",
        "sex",
        "romance",
        "romantic",
        "marriage",
        "single",
        "singles",
        "relationships",
        "couples",
        "love",
        "hinge",
        "tinder",
        "intimacy",
    ),
    "Nightlife, drinking & third places": (
        "drinking",
        "alcohol",
        "sober",
        "nightlife",
        "club",
        "clubs",
        "bar",
        "bars",
        "third place",
        "third places",
        "hang out",
        "going out",
        "party",
    ),
    "Economics of everyday life": (
        "salary",
        "wages",
        "pay",
        "housing",
        "rent",
        "affordability",
        "cost of living",
        "inflation",
        "economy",
        "economic",
        "wealth",
        "middle class",
        "incentives",
        "tipping",
        "prices",
    ),
    "Education, teaching & work": (
        "teacher",
        "teachers",
        "school",
        "schools",
        "education",
        "college",
        "university",
        "students",
        "career",
        "job",
        "jobs",
        "workplace",
        "remote work",
        "burnout",
        "hiring",
    ),
    "Psychology & modern culture": (
        "psychology",
        "culture",
        "habits",
        "behavior",
        "happiness",
        "anxiety",
        "attention",
        "trust",
        "community",
        "identity",
        "norms",
        "status",
    ),
}


class _HTMLTextExtractor(HTMLParser):
    SKIP_TAGS = {"script", "style", "nav", "header", "footer", "noscript", "svg", "aside"}

    def __init__(self) -> None:
        super().__init__()
        self._skip_depth = 0
        self.og_image: str | None = None
        self.parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        low = tag.lower()
        if low in self.SKIP_TAGS:
            self._skip_depth += 1
            return
        if low == "meta":
            attr_map = {k.lower(): (v or "") for k, v in attrs}
            prop = attr_map.get("property", "").lower() or attr_map.get("name", "").lower()
            if prop in ("og:image", "twitter:image") and not self.og_image:
                content = attr_map.get("content", "").strip()
                if content:
                    self.og_image = content

    def handle_endtag(self, tag: str) -> None:
        low = tag.lower()
        if low in self.SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1

    def handle_data(self, data: str) -> None:
        if self._skip_depth == 0:
            text = data.strip()
            if text:
                self.parts.append(text)


def _strip_html(raw: str) -> str:
    if not raw:
        return ""
    no_tags = re.sub(r"<[^>]+>", " ", raw)
    unescaped = html.unescape(no_tags)
    return re.sub(r"\s+", " ", unescaped).strip()


def _extract_first_img(raw_html: str) -> str | None:
    if not raw_html:
        return None
    match = re.search(r'<img[^>]+src=["\']([^"\']+)["\']', raw_html, re.IGNORECASE)
    if match:
        url = match.group(1).strip()
        if url.startswith(("http://", "https://")):
            return url
    return None


def _parse_date(raw: str | None) -> datetime | None:
    if not raw:
        return None
    raw = raw.strip()
    if not raw:
        return None
    # Try ISO-8601 first
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except ValueError:
        pass
    # Try RFC-2822 (RSS pubDate)
    try:
        dt = email.utils.parsedate_to_datetime(raw)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _local_name(tag: str) -> str:
    if "}" in tag:
        return tag.split("}", 1)[1].lower()
    return tag.lower()


def _child_text(elem: ET.Element, *names: str) -> str:
    wanted = {n.lower() for n in names}
    for child in elem:
        if _local_name(child.tag) in wanted:
            text = "".join(child.itertext()).strip()
            if text:
                return text
    return ""


def parse_feed_xml(xml_text: str, source: dict[str, Any]) -> list[dict[str, Any]]:
    """Parse RSS 2.0 or Atom XML into normalized candidate article dicts."""
    if not xml_text.strip():
        return []
    # Strip any leading BOM/whitespace before XML declaration
    cleaned = xml_text.lstrip("\ufeff \t\r\n")
    try:
        root = ET.fromstring(cleaned)
    except ET.ParseError as exc:
        logger.warning("Failed to parse XML for %s: %s", source.get("name"), exc)
        return []

    root_name = _local_name(root.tag)
    entries: list[ET.Element] = []
    is_atom = False
    if root_name == "feed":
        is_atom = True
        entries = [el for el in root if _local_name(el.tag) == "entry"]
    else:
        channel = next((el for el in root if _local_name(el.tag) == "channel"), None)
        container = channel if channel is not None else root
        entries = [el for el in container if _local_name(el.tag) == "item"]

    items: list[dict[str, Any]] = []
    source_name = source["name"]
    default_topics = list(source.get("default_topics") or [])

    for entry in entries[:25]:
        title = _strip_html(_child_text(entry, "title"))
        if not title:
            continue

        link = ""
        if is_atom:
            for child in entry:
                if _local_name(child.tag) == "link":
                    rel = (child.attrib.get("rel") or "alternate").lower()
                    href = (child.attrib.get("href") or "").strip()
                    if href and rel == "alternate":
                        link = href
                        break
                    if href and not link:
                        link = href
        else:
            link = _child_text(entry, "link").strip()
            if not link:
                guid = _child_text(entry, "guid").strip()
                if guid.startswith(("http://", "https://")):
                    link = guid

        if not link.startswith(("http://", "https://")):
            continue

        raw_desc = _child_text(entry, "description", "summary", "encoded", "content")
        raw_content = _child_text(entry, "encoded", "content")
        combined_lower = f"{raw_desc} {raw_content}".lower()
        paywall_flag = any(marker in combined_lower for marker in PAYWALL_MARKERS)

        excerpt = _strip_html(raw_desc)[:450]
        if len(_strip_html(raw_desc)) > 450:
            excerpt = excerpt.rsplit(" ", 1)[0] + "…"

        author = _child_text(entry, "creator", "author")
        if is_atom and not author:
            for child in entry:
                if _local_name(child.tag) == "author":
                    author = _child_text(child, "name")
                    if author:
                        break
        author = _strip_html(author)[:120] or None

        pub_raw = _child_text(entry, "pubdate", "published", "updated", "date")
        published_dt = _parse_date(pub_raw)

        image_url: str | None = None
        for child in entry:
            cname = _local_name(child.tag)
            if cname in ("content", "thumbnail") and "url" in child.attrib:
                cand_img = child.attrib["url"].strip()
                if cand_img.startswith(("http://", "https://")):
                    image_url = cand_img
                    break
            if cname == "enclosure":
                enc_type = (child.attrib.get("type") or "").lower()
                enc_url = (child.attrib.get("url") or "").strip()
                if enc_type.startswith("image/") and enc_url.startswith(("http://", "https://")):
                    image_url = enc_url
                    break
        if not image_url:
            image_url = _extract_first_img(raw_content or raw_desc)

        items.append(
            {
                "url": link,
                "title": title[:300],
                "author": author,
                "source_name": source_name,
                "published_at": published_dt.isoformat() if published_dt else None,
                "excerpt": excerpt or None,
                "image_url": image_url,
                "matched_topics": default_topics,
                "paywall_flag": paywall_flag,
            }
        )
    return items


async def _fetch_single_feed(
    client: httpx.AsyncClient, source: dict[str, Any]
) -> list[dict[str, Any]]:
    try:
        resp = await client.get(source["feed_url"])
        if resp.status_code != 200:
            logger.warning(
                "Feed %s returned HTTP %s", source.get("name"), resp.status_code
            )
            return []
        return parse_feed_xml(resp.text, source)
    except Exception as exc:
        logger.warning("Feed %s fetch failed: %s", source.get("name"), exc)
        return []


async def fetch_all_feeds(sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not sources:
        return []
    async with httpx.AsyncClient(
        timeout=8.0,
        follow_redirects=True,
        headers={"User-Agent": USER_AGENT, "Accept": "application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8"},
    ) as client:
        results = await asyncio.gather(
            *(_fetch_single_feed(client, src) for src in sources),
            return_exceptions=True,
        )
    seen_urls: set[str] = set()
    merged: list[dict[str, Any]] = []
    for batch in results:
        if isinstance(batch, Exception):
            continue
        for item in batch:
            url = item["url"]
            if url not in seen_urls:
                seen_urls.add(url)
                merged.append(item)
    return merged


def _is_safe_public_url(url: str) -> bool:
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        host = parsed.hostname.lower()
        if host in ("localhost", "127.0.0.1", "::1") or host.endswith(".local"):
            return False
        try:
            ip = ipaddress.ip_address(host)
            return ip.is_global
        except ValueError:
            infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
            for _, _, _, _, sockaddr in infos:
                ip = ipaddress.ip_address(sockaddr[0])
                if not ip.is_global:
                    return False
            return True
    except Exception:
        return False


def fetch_article_details(url: str) -> dict[str, Any]:
    """Fetch a single winning article to verify readability, read time, og:image, and body text."""
    result: dict[str, Any] = {
        "ok": False,
        "paywalled": False,
        "text": "",
        "read_time_mins": None,
        "image_url": None,
    }
    if not _is_safe_public_url(url):
        return result

    try:
        with httpx.Client(
            timeout=8.0,
            follow_redirects=True,
            max_redirects=4,
            headers={"User-Agent": USER_AGENT},
        ) as client:
            resp = client.get(url)
            if resp.status_code != 200:
                return result
            raw_html = resp.text[:1_500_000]
    except Exception as exc:
        logger.warning("Article fetch failed for %s: %s", url, exc)
        return result

    parser = _HTMLTextExtractor()
    try:
        parser.feed(raw_html)
    except Exception:
        pass

    text = re.sub(r"\s+", " ", " ".join(parser.parts)).strip()
    lower_text = text.lower()
    paywalled = any(marker in lower_text for marker in PAYWALL_MARKERS)
    word_count = len(text.split())

    if paywalled or word_count < 140:
        result["paywalled"] = paywalled
        result["text"] = text[:4000]
        return result

    og_image = parser.og_image
    if og_image and not og_image.startswith(("http://", "https://")):
        og_image = urljoin(url, og_image)

    result["ok"] = True
    result["paywalled"] = False
    result["text"] = text[:14_000]
    result["read_time_mins"] = max(2, min(45, round(word_count / 230)))
    result["image_url"] = og_image
    return result


def _call_gemini_json(prompt: str, schema: dict[str, Any]) -> dict[str, Any] | None:
    """Call Gemini Interactions REST API with structured JSON output. Returns None on failure."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    headers = {
        "x-goog-api-key": api_key,
        "Content-Type": "application/json",
        "Api-Revision": GEMINI_API_REVISION,
    }

    for model in GEMINI_MODELS:
        payload = {
            "model": model,
            "input": prompt,
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": schema,
            },
        }
        try:
            with httpx.Client(timeout=25.0) as client:
                resp = client.post(GEMINI_INTERACTIONS_URL, headers=headers, json=payload)
            if resp.status_code != 200:
                logger.warning(
                    "Gemini %s returned HTTP %s: %s",
                    model,
                    resp.status_code,
                    resp.text[:300],
                )
                continue
            body = resp.json()
            text = _extract_interaction_text(body)
            if not text:
                logger.warning("Gemini %s returned empty text output", model)
                continue
            return json.loads(text)
        except Exception as exc:
            logger.warning("Gemini %s call failed: %s", model, exc)
            continue

    return None


def _extract_interaction_text(body: dict[str, Any]) -> str:
    # Standard Interactions API response: steps[].content[].text
    for step in body.get("steps") or []:
        if step.get("type") == "model_output":
            parts = [
                c.get("text", "")
                for c in (step.get("content") or [])
                if c.get("type") == "text" and c.get("text")
            ]
            if parts:
                return "\n".join(parts).strip()
    # Fallback shape: outputs[].text
    for out in body.get("outputs") or []:
        if out.get("type") == "text" and out.get("text"):
            return str(out["text"]).strip()
    if body.get("output_text"):
        return str(body["output_text"]).strip()
    return ""


def _match_topics_heuristic(
    candidate: dict[str, Any], active_topics: list[str]
) -> list[str]:
    blob = f"{candidate.get('title', '')} {candidate.get('excerpt', '')}".lower()
    matched: list[str] = []
    for topic in active_topics:
        kws = TOPIC_KEYWORDS.get(topic, ())
        if any(kw in blob for kw in kws):
            matched.append(topic)
            continue
        # Fallback: match words from custom topic names
        words = [w for w in re.findall(r"[a-z]{4,}", topic.lower()) if w not in ("with", "from", "into", "about")]
        if words and any(w in blob for w in words):
            matched.append(topic)
    if not matched:
        for default_t in candidate.get("matched_topics") or []:
            if default_t in active_topics:
                matched.append(default_t)
    return matched[:3]


def fallback_rank_candidates(
    candidates: list[dict[str, Any]],
    interests: list[dict[str, Any]],
    recent_sources: list[str],
    source_tiers: dict[str, str],
    is_weekend: bool,
) -> dict[str, Any]:
    """Deterministic zero-API-key ranking fallback."""
    active_topics = [i["topic"] for i in interests if i.get("active", True)]
    weight_map = {i["topic"]: float(i.get("weight", 1.0)) for i in interests}
    now = datetime.now(timezone.utc)

    scored: list[tuple[float, dict[str, Any], list[str]]] = []
    for cand in candidates:
        if cand.get("paywall_flag"):
            continue
        matched = _match_topics_heuristic(cand, active_topics)
        score = sum(weight_map.get(t, 1.0) for t in matched) * 2.0

        # Keyword density bonus
        blob = f"{cand.get('title', '')} {cand.get('excerpt', '')}".lower()
        for topic in matched:
            for kw in TOPIC_KEYWORDS.get(topic, ()):
                if kw in blob:
                    score += 0.45

        # Recency bonus
        pub_dt = _parse_date(cand.get("published_at"))
        if pub_dt:
            age_days = max(0.0, (now - pub_dt).total_seconds() / 86400.0)
            score += max(0.0, 2.0 - age_days * 0.25)

        # Weekday vs weekend length fit
        tier = source_tiers.get(cand.get("source_name", ""), "medium")
        if is_weekend and tier == "longform":
            score += 1.0
        elif not is_weekend and tier in ("quick", "medium"):
            score += 0.7

        # Source diversity penalty if used in the last 3 days
        if cand.get("source_name") in recent_sources:
            score -= 1.8

        # Slight boost for question/explainer headlines ("Why ...", "How ...")
        if re.match(r"^(why|how|what|the decline|the rise|inside)\b", (cand.get("title") or "").lower()):
            score += 0.9

        scored.append((score, cand, matched))

    if not scored:
        scored = [(0.0, c, []) for c in candidates]

    scored.sort(key=lambda item: item[0], reverse=True)
    winner_score, winner, winner_topics = scored[0]
    runner_ups = [c["id"] for _, c, _ in scored[1:3]]

    return {
        "winner_id": winner["id"],
        "runner_up_ids": runner_ups,
        "matched_topics": winner_topics,
        "curation_score": round(winner_score, 2),
        "used_llm": False,
    }


def curate_pick_stage1(
    candidates: list[dict[str, Any]],
    interests: list[dict[str, Any]],
    recent_feedback: list[dict[str, Any]],
    recent_sources: list[str],
    source_tiers: dict[str, str],
    is_weekend: bool,
) -> dict[str, Any]:
    """Stage 1: Pick 1 winner + 2 runner-ups from up to 60 candidates."""
    eligible = [c for c in candidates if not c.get("paywall_flag")] or candidates
    eligible = eligible[:60]
    if not eligible:
        raise ValueError("No candidate articles available")

    active_topics = [i["topic"] for i in interests if i.get("active", True)]
    id_set = {c["id"] for c in eligible}

    interest_lines = [
        f"- {i['topic']} (weight: {float(i.get('weight', 1.0)):.2f})"
        for i in interests
        if i.get("active", True)
    ]
    feedback_lines = [
        f"- [{fb['source_name']}] {fb['title']} -> avg rating {fb['avg_rating']:+.1f}"
        for fb in recent_feedback[:10]
    ]
    cand_lines = []
    for idx, c in enumerate(eligible, 1):
        tier = source_tiers.get(c["source_name"], "medium")
        pub = (c.get("published_at") or "")[:10]
        excerpt = (c.get("excerpt") or "")[:200]
        cand_lines.append(
            f"{idx}. id={c['id']} | source={c['source_name']} ({tier}) | date={pub} | "
            f"title={c['title']} | excerpt={excerpt}"
        )

    cadence_note = (
        "Today is a weekend — slightly prefer thoughtful longform/deep-dive essays when quality is tied."
        if is_weekend
        else "Today is a weekday — slightly prefer crisp 5-10 min explainers when quality is tied."
    )

    prompt = (
        "You are curating ONE intellectually stimulating daily article for a couple in their 20s "
        "(Ansh and Anisha) to read separately and discuss on FaceTime.\n\n"
        "Their favorite kind of reads: empirical, counterintuitive explainers on modern sociology, "
        "generational shifts (like why Gen Z is having less sex or going to clubs/drinking less), "
        "everyday economics & incentives (like why teachers have low salaries), dating/loneliness, "
        "education, work, and modern culture. Avoid dry breaking political news, stock tickers, "
        "or niche corporate press releases.\n\n"
        f"{cadence_note}\n"
        f"Recently featured publications (avoid repeating if another strong pick exists): {', '.join(recent_sources) or 'none'}\n\n"
        "Active interests (use ONLY these exact strings for matched_topics):\n"
        + ("\n".join(interest_lines) or "- Gen Z & social shifts")
        + "\n\nRecent ratings (never includes private text):\n"
        + ("\n".join(feedback_lines) or "- None yet")
        + "\n\nCandidate articles:\n"
        + "\n".join(cand_lines)
        + "\n\nPick the single best winner_id and 2 distinct runner_up_ids from the candidate IDs above, "
        "plus matched_topics (1-3 exact strings from Active interests) for the winner."
    )

    schema = {
        "type": "object",
        "properties": {
            "winner_id": {"type": "string"},
            "runner_up_ids": {
                "type": "array",
                "items": {"type": "string"},
            },
            "matched_topics": {
                "type": "array",
                "items": {"type": "string"},
            },
        },
        "required": ["winner_id", "runner_up_ids", "matched_topics"],
    }

    parsed = _call_gemini_json(prompt, schema)
    if parsed and parsed.get("winner_id") in id_set:
        winner_id = parsed["winner_id"]
        runner_ups = [
            rid
            for rid in (parsed.get("runner_up_ids") or [])
            if rid in id_set and rid != winner_id
        ][:2]
        # Pad runner_ups deterministically if LLM returned fewer than 2
        if len(runner_ups) < 2:
            fb = fallback_rank_candidates(
                eligible, interests, recent_sources, source_tiers, is_weekend
            )
            for rid in [fb["winner_id"], *fb["runner_up_ids"]]:
                if rid != winner_id and rid not in runner_ups and len(runner_ups) < 2:
                    runner_ups.append(rid)

        valid_topics = [
            t for t in (parsed.get("matched_topics") or []) if t in active_topics
        ][:3]
        if not valid_topics:
            winner_obj = next(c for c in eligible if c["id"] == winner_id)
            valid_topics = _match_topics_heuristic(winner_obj, active_topics)

        return {
            "winner_id": winner_id,
            "runner_up_ids": runner_ups,
            "matched_topics": valid_topics,
            "curation_score": 10.0,
            "used_llm": True,
        }

    return fallback_rank_candidates(
        eligible, interests, recent_sources, source_tiers, is_weekend
    )


def generate_prompts_stage2(
    article: dict[str, Any],
    article_text: str,
    matched_topics: list[str],
) -> dict[str, Any]:
    """Stage 2: Generate a grounded 'why_picked' hook and 2-3 discussion prompts from the real article text."""
    excerpt_or_body = (article_text or article.get("excerpt") or "")[:10_000]

    prompt = (
        "You just picked today's shared article for Ansh and Anisha (a couple who love empirical, "
        "thought-provoking explainers about modern life, generational shifts, dating, work, and economics).\n\n"
        f"Title: {article.get('title')}\n"
        f"Publication: {article.get('source_name')}\n"
        f"Topics: {', '.join(matched_topics) or 'modern society'}\n\n"
        f"Article text:\n{excerpt_or_body}\n\n"
        "Write:\n"
        "1. why_picked: 1-2 crisp, engaging sentences explaining the core thesis/surprising angle of THIS article "
        "and why it'll make a fun discussion (no spoilers of every conclusion, no generic fluff).\n"
        "2. discussion_prompts: 3 specific, opinion-sparking questions grounded in the actual claims, data, or "
        "tradeoffs in this article — ideal for a couple to discuss together."
    )

    schema = {
        "type": "object",
        "properties": {
            "why_picked": {"type": "string"},
            "discussion_prompts": {
                "type": "array",
                "items": {"type": "string"},
            },
        },
        "required": ["why_picked", "discussion_prompts"],
    }

    parsed = _call_gemini_json(prompt, schema)
    if parsed and parsed.get("why_picked") and parsed.get("discussion_prompts"):
        prompts = [
            str(q).strip()
            for q in parsed["discussion_prompts"]
            if str(q).strip()
        ][:3]
        if prompts:
            return {
                "why_picked": str(parsed["why_picked"]).strip()[:400],
                "discussion_prompts": prompts,
            }

    return fallback_prompts(article, matched_topics)


def fallback_prompts(
    article: dict[str, Any], matched_topics: list[str]
) -> dict[str, Any]:
    topic_str = matched_topics[0] if matched_topics else "modern life"
    excerpt = (article.get("excerpt") or "").strip()
    why = (
        f"A fresh piece from {article.get('source_name', 'today')} touching on {topic_str.lower()}."
        if not excerpt
        else excerpt[:220]
    )
    return {
        "why_picked": why,
        "discussion_prompts": [
            "What argument or data point in this piece surprised you the most?",
            "Does the author's explanation match what you actually see among our friends and generation?",
            "If you could push back on one assumption in this article, what would it be?",
        ],
    }
