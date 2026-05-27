import logging

from fastapi import APIRouter, Depends, HTTPException

from deps import get_current_player_slug
from models import ChessGameDetail, ChessGameSummary, MoveRequest
from services import chess as chess_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chess", tags=["chess"])


@router.get("/games", response_model=list[ChessGameSummary])
async def list_games(_player_slug: str = Depends(get_current_player_slug)):
    try:
        rows = chess_service.list_games()
        return [ChessGameSummary(**row) for row in rows]
    except Exception as exc:
        logger.error("Failed to list games: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load games.") from exc


@router.post("/games", response_model=ChessGameDetail, status_code=201)
async def create_game(player_slug: str = Depends(get_current_player_slug)):
    try:
        game = chess_service.create_game(player_slug)
        return ChessGameDetail(**game)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to create game: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to create game.") from exc


@router.get("/games/{session_id}", response_model=ChessGameDetail)
async def get_game(session_id: str, player_slug: str = Depends(get_current_player_slug)):
    game = chess_service.get_game(session_id, player_slug)
    if not game:
        raise HTTPException(status_code=404, detail="Game not found")
    return ChessGameDetail(**game)


@router.post("/games/{session_id}/move", response_model=ChessGameDetail)
async def make_move(
    session_id: str,
    body: MoveRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        game = chess_service.make_move(
            session_id,
            player_slug,
            body.from_square,
            body.to_square,
            body.promotion,
        )
        return ChessGameDetail(**game)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to make move: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to make move.") from exc


@router.post("/games/{session_id}/undo", response_model=ChessGameDetail)
async def undo_move(session_id: str, player_slug: str = Depends(get_current_player_slug)):
    try:
        game = chess_service.undo_move(session_id, player_slug)
        return ChessGameDetail(**game)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to undo move: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to undo move.") from exc


@router.post("/games/{session_id}/resign", response_model=ChessGameDetail)
async def resign(session_id: str, player_slug: str = Depends(get_current_player_slug)):
    try:
        game = chess_service.resign_game(session_id, player_slug)
        return ChessGameDetail(**game)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to resign: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to resign.") from exc
