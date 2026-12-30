import hmac
import logging
import os

from fastapi import APIRouter, Depends, HTTPException, Query, Request

from deps import get_current_player_slug
from models import (
    DailyReadArchiveItem,
    DailyReadDetail,
    SaveReadResponseRequest,
    SelectDailyPickRequest,
    ToggleReadRequest,
)
from services import reads as reads_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/reads", tags=["reads"])


def _verify_cron_secret(request: Request) -> None:
    expected = os.getenv("CRON_SECRET", "").strip()
    if not expected:
        raise HTTPException(status_code=503, detail="CRON_SECRET is not configured")
    auth_header = request.headers.get("authorization", "")
    token = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
    if not token or not hmac.compare_digest(token, expected):
        raise HTTPException(status_code=401, detail="Invalid cron secret")


@router.get("/cron/daily")
def cron_daily(request: Request):
    _verify_cron_secret(request)
    try:
        return reads_service.run_daily_curation()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Daily read cron failed: %s", exc)
        raise HTTPException(status_code=500, detail="Daily read curation failed.") from exc


@router.get("/today", response_model=DailyReadDetail)
def get_today(
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        detail = reads_service.get_today_read(player_slug)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to load today's read: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load today's read.") from exc
    if not detail:
        raise HTTPException(status_code=404, detail="Today's read is not available yet.")
    return DailyReadDetail(**detail)


@router.post("/today/swap", response_model=DailyReadDetail)
def swap_today(player_slug: str = Depends(get_current_player_slug)):
    try:
        detail = reads_service.swap_today_read(player_slug)
        return DailyReadDetail(**detail)
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to swap today's read: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to swap today's pick.") from exc


@router.post("/today/pick", response_model=DailyReadDetail)
def select_today_pick(
    body: SelectDailyPickRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        detail = reads_service.select_today_pick(player_slug, target_index=body.index)
        return DailyReadDetail(**detail)
    except PermissionError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to switch today's read: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to switch today's pick.") from exc


@router.post("/{daily_read_id}/read", response_model=DailyReadDetail)
def toggle_read(
    daily_read_id: str,
    body: ToggleReadRequest | None = None,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        detail = reads_service.toggle_read(
            daily_read_id,
            player_slug,
            is_read=body.is_read if body else None,
        )
        return DailyReadDetail(**detail)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to toggle read state: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to update read status.") from exc


@router.put("/{daily_read_id}/response", response_model=DailyReadDetail)
def save_response(
    daily_read_id: str,
    body: SaveReadResponseRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        detail = reads_service.save_response(
            daily_read_id,
            player_slug,
            rating=body.rating,
        )
        return DailyReadDetail(**detail)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to save read response: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to save your response.") from exc


@router.get("/archive", response_model=list[DailyReadArchiveItem])
def list_archive(
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        rows = reads_service.list_archive(player_slug, limit=limit, offset=offset)
        return [DailyReadArchiveItem(**row) for row in rows]
    except Exception as exc:
        logger.error("Failed to load read archive: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load archive.") from exc
