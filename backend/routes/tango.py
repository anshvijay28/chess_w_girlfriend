import logging

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Response

from deps import get_current_player_slug
from models import (
    CreateTangoMatchRequest,
    TangoHeadToHeadStats,
    TangoMatchDetail,
    TangoMatchState,
    TangoMatchSummary,
    TangoProgressRequest,
    TangoReadyRequest,
    TangoRematchResponse,
    TangoRevealResponse,
    TangoSubmitRequest,
    TangoTimeResponse,
)
from services import tango as tango_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tango", tags=["tango"])


def _parse_etag_version(if_none_match: str | None) -> int | None:
    if not if_none_match:
        return None
    cleaned = if_none_match.strip()
    if cleaned.startswith("W/"):
        cleaned = cleaned[2:].strip()
    cleaned = cleaned.strip('"')
    if cleaned.startswith("v") and cleaned[1:].isdigit():
        return int(cleaned[1:])
    if cleaned.isdigit():
        return int(cleaned)
    return None


@router.get("/time", response_model=TangoTimeResponse)
def get_server_time(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return TangoTimeResponse(server_now_ms=tango_service.server_time_ms())


@router.get("/stats", response_model=TangoHeadToHeadStats)
def get_stats(_player_slug: str = Depends(get_current_player_slug)):
    try:
        data = tango_service.get_stats()
        return TangoHeadToHeadStats(**data)
    except Exception as exc:
        logger.error("Failed to load tango stats: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load Tango stats.") from exc


@router.get("/matches", response_model=list[TangoMatchSummary])
def list_matches(player_slug: str = Depends(get_current_player_slug)):
    try:
        rows = tango_service.list_matches(player_slug)
        return [TangoMatchSummary(**row) for row in rows]
    except Exception as exc:
        logger.error("Failed to list tango matches: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load Tango matches.") from exc


@router.post("/matches", response_model=TangoMatchDetail, status_code=201)
def create_match(
    body: CreateTangoMatchRequest | None = None,
    player_slug: str = Depends(get_current_player_slug),
):
    opts = body or CreateTangoMatchRequest()
    try:
        match = tango_service.create_match(
            player_slug,
            mode=opts.mode,
            difficulty=opts.difficulty,
            title=opts.title,
        )
        return TangoMatchDetail(**match)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to create tango match: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to create Tango match.") from exc


@router.get("/matches/{session_id}", response_model=TangoMatchDetail)
def get_match(
    session_id: str,
    response: Response,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        match = tango_service.get_match(session_id, player_slug)
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to load tango match %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to load Tango match.") from exc

    if not match:
        raise HTTPException(status_code=404, detail="Match not found")

    response.headers["Cache-Control"] = "no-store"
    response.headers["ETag"] = f'"v{match["version"]}"'
    return TangoMatchDetail(**match)


@router.get("/matches/{session_id}/state", response_model=TangoMatchState)
def get_match_state(
    session_id: str,
    response: Response,
    since_version: int | None = Query(default=None, ge=0),
    if_none_match: str | None = Header(default=None, alias="If-None-Match"),
    player_slug: str = Depends(get_current_player_slug),
):
    effective_since = (
        since_version if since_version is not None else _parse_etag_version(if_none_match)
    )
    try:
        state, not_modified = tango_service.get_match_state(
            session_id, player_slug, since_version=effective_since
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to load tango match state %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to load match state.") from exc

    if not state:
        raise HTTPException(status_code=404, detail="Match not found")

    etag = f'"v{state["version"]}"'
    if not_modified:
        return Response(
            status_code=304,
            headers={"ETag": etag, "Cache-Control": "no-store"},
        )

    response.headers["Cache-Control"] = "no-store"
    response.headers["ETag"] = etag
    return TangoMatchState(**state)


@router.post("/matches/{session_id}/ready", response_model=TangoMatchDetail)
def set_ready(
    session_id: str,
    body: TangoReadyRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        match = tango_service.set_ready(session_id, player_slug, body.ready)
        return TangoMatchDetail(**match)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to update ready state %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to update ready state.") from exc


@router.post("/matches/{session_id}/reveal", response_model=TangoRevealResponse)
def reveal_board(
    session_id: str,
    response: Response,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        result = tango_service.reveal_board(session_id, player_slug)
        response.headers["Cache-Control"] = "no-store"
        return TangoRevealResponse(**result)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to reveal tango board %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to reveal board.") from exc


@router.post("/matches/{session_id}/progress", status_code=204)
def update_progress(
    session_id: str,
    body: TangoProgressRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        tango_service.update_progress(session_id, player_slug, body.filled_count)
        return Response(status_code=204)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to update tango progress %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to update progress.") from exc


@router.post("/matches/{session_id}/submit", response_model=TangoMatchDetail)
def submit_solution(
    session_id: str,
    body: TangoSubmitRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        match = tango_service.submit_solution(
            session_id,
            player_slug,
            body.grid,
            client_elapsed_ms=body.client_elapsed_ms,
        )
        return TangoMatchDetail(**match)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to submit tango solution %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to submit solution.") from exc


@router.post("/matches/{session_id}/settle", response_model=TangoMatchDetail)
def settle_match(
    session_id: str,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        match = tango_service.settle_match(session_id, player_slug)
        return TangoMatchDetail(**match)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to settle tango match %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to settle match.") from exc


@router.post("/matches/{session_id}/forfeit", response_model=TangoMatchDetail)
def forfeit_match(
    session_id: str,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        match = tango_service.forfeit_match(session_id, player_slug)
        return TangoMatchDetail(**match)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to forfeit tango match %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to forfeit match.") from exc


@router.post("/matches/{session_id}/rematch", response_model=TangoRematchResponse)
def create_rematch(
    session_id: str,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        rematch_id = tango_service.create_rematch(session_id, player_slug)
        return TangoRematchResponse(rematch_session_id=rematch_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to create tango rematch %s: %s", session_id, exc)
        raise HTTPException(status_code=500, detail="Failed to create rematch.") from exc
