import logging

from fastapi import APIRouter, Depends, HTTPException

from deps import get_current_player_slug
from models import HeadToHeadStats
from services import stats as stats_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/stats", tags=["stats"])


@router.get("", response_model=HeadToHeadStats)
async def get_stats(_player_slug: str = Depends(get_current_player_slug)):
    try:
        data = stats_service.get_head_to_head()
        return HeadToHeadStats(**data)
    except Exception as exc:
        logger.error("Failed to load stats: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load stats.") from exc
