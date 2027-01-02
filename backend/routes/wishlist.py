import logging

from fastapi import APIRouter, Depends, HTTPException

from deps import get_current_player_slug
from models import (
    CreateWishlistItemRequest,
    SetWishlistPurchasedRequest,
    UpdateWishlistItemRequest,
    WishlistItem,
    WishlistOverview,
)
from services import wishlist as wishlist_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/wishlist", tags=["wishlist"])


@router.get("", response_model=WishlistOverview)
def get_wishlist(player_slug: str = Depends(get_current_player_slug)):
    try:
        data = wishlist_service.get_wishlist_overview(player_slug)
        return WishlistOverview(**data)
    except Exception as exc:
        logger.error("Failed to load wishlist: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load wishlist.") from exc


@router.post("", response_model=WishlistItem, status_code=201)
def create_wishlist_item(
    body: CreateWishlistItemRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        row = wishlist_service.create_item(
            player_slug,
            title=body.title,
            url=body.url,
            price=body.price,
            notes=body.notes,
            priority=body.priority,
        )
        return WishlistItem(**row)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to create wishlist item: %s", exc)
        raise HTTPException(
            status_code=500, detail="Failed to create wishlist item."
        ) from exc


@router.patch("/{item_id}", response_model=WishlistItem)
def update_wishlist_item(
    item_id: str,
    body: UpdateWishlistItemRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        row = wishlist_service.update_item(
            item_id,
            player_slug,
            fields_set=body.model_fields_set,
            title=body.title,
            url=body.url,
            price=body.price,
            notes=body.notes,
            priority=body.priority,
            received=body.received,
        )
        return WishlistItem(**row)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to update wishlist item: %s", exc)
        raise HTTPException(
            status_code=500, detail="Failed to update wishlist item."
        ) from exc


@router.patch("/{item_id}/purchased", response_model=WishlistItem)
def set_wishlist_item_purchased(
    item_id: str,
    body: SetWishlistPurchasedRequest,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        row = wishlist_service.set_item_purchased(
            item_id,
            player_slug,
            purchased=body.purchased,
        )
        return WishlistItem(**row)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to update purchased status: %s", exc)
        raise HTTPException(
            status_code=500, detail="Failed to update purchased status."
        ) from exc


@router.delete("/{item_id}", status_code=204)
def delete_wishlist_item(
    item_id: str,
    player_slug: str = Depends(get_current_player_slug),
):
    try:
        wishlist_service.delete_item(item_id, player_slug)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to delete wishlist item: %s", exc)
        raise HTTPException(
            status_code=500, detail="Failed to delete wishlist item."
        ) from exc
