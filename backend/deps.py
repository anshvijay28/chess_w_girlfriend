from fastapi import Depends, Request

from session_auth import get_session_player


def get_current_player_slug(request: Request) -> str:
    return get_session_player(request)


CurrentPlayer = Depends(get_current_player_slug)
