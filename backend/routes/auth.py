import logging

from fastapi import APIRouter, Depends, HTTPException, Response

from deps import get_current_player_slug
from models import LoginRequest, LoginResponse, PlayerPublic
from services import players as players_service
from session_auth import cookie_settings, create_session_token, verify_password

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, response: Response):
    if not verify_password(body.player, body.password):
        raise HTTPException(status_code=401, detail="Wrong password, try again.")

    player = players_service.get_player_by_slug(body.player)
    if not player:
        raise HTTPException(
            status_code=503,
            detail="Database not ready. Run scripts/supabase_migration.sql first.",
        )

    token = create_session_token(body.player)
    response.set_cookie(value=token, **cookie_settings())
    return LoginResponse(**players_service.public_player(player), session_token=token)


@router.post("/logout")
def logout(response: Response):
    settings = cookie_settings()
    response.delete_cookie(
        key=settings["key"],
        path=settings["path"],
        samesite=settings["samesite"],
    )
    return {"ok": True}


@router.get("/me", response_model=PlayerPublic)
def me(player_slug: str = Depends(get_current_player_slug)):
    player = players_service.get_player_by_slug(player_slug)
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    return PlayerPublic(**players_service.public_player(player))
