import logging

from fastapi import APIRouter, Depends, HTTPException

from deps import get_current_player_slug
from models import CreateDevNoteRequest, DevNote, UpdateDevNoteRequest
from services import dev_notes as dev_notes_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/dev-notes", tags=["dev-notes"])


def require_ansh(player_slug: str = Depends(get_current_player_slug)) -> str:
    if player_slug != "ansh":
        raise HTTPException(status_code=403, detail="Only Ansh can access dev notes.")
    return player_slug


def require_anisha(player_slug: str = Depends(get_current_player_slug)) -> str:
    if player_slug != "anisha":
        raise HTTPException(
            status_code=403, detail="This endpoint is only for Anisha."
        )
    return player_slug


@router.get("/sent", response_model=list[DevNote])
def list_sent_notes(_anisha: str = Depends(require_anisha)):
    """Return only notes Anisha sent to Ansh — never Ansh's private notes."""
    try:
        rows = dev_notes_service.list_notes(author_slug="anisha")
        return [DevNote(**row) for row in rows]
    except Exception as exc:
        logger.error("Failed to list Anisha's sent notes: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load sent notes.") from exc


@router.post("/from-anisha", response_model=DevNote, status_code=201)
def send_note_from_anisha(
    body: CreateDevNoteRequest, _anisha: str = Depends(require_anisha)
):
    try:
        row = dev_notes_service.create_note(
            body.content, body.category, author_slug="anisha"
        )
        return DevNote(**row)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to send note from Anisha: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to send note.") from exc


@router.get("", response_model=list[DevNote])
def list_notes(_ansh: str = Depends(require_ansh)):
    try:
        rows = dev_notes_service.list_notes()
        return [DevNote(**row) for row in rows]
    except Exception as exc:
        logger.error("Failed to list dev notes: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to load dev notes.") from exc


@router.post("", response_model=DevNote, status_code=201)
def create_note(body: CreateDevNoteRequest, _ansh: str = Depends(require_ansh)):
    try:
        row = dev_notes_service.create_note(
            body.content, body.category, author_slug="ansh"
        )
        return DevNote(**row)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to create dev note: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to create dev note.") from exc


@router.patch("/{note_id}", response_model=DevNote)
def update_note(
    note_id: str,
    body: UpdateDevNoteRequest,
    _ansh: str = Depends(require_ansh),
):
    try:
        row = dev_notes_service.update_note(
            note_id,
            content=body.content,
            category=body.category,
            done=body.done,
        )
        return DevNote(**row)
    except ValueError as exc:
        status = 404 if str(exc) == "Note not found" else 400
        raise HTTPException(status_code=status, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to update dev note: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to update dev note.") from exc


@router.delete("/{note_id}", status_code=204)
def delete_note(note_id: str, _ansh: str = Depends(require_ansh)):
    try:
        dev_notes_service.delete_note(note_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.error("Failed to delete dev note: %s", exc)
        raise HTTPException(status_code=500, detail="Failed to delete dev note.") from exc
