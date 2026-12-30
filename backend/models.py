from typing import Literal

from pydantic import BaseModel, Field


class PlayerPublic(BaseModel):
    id: str
    slug: str
    display_name: str


class LoginResponse(PlayerPublic):
    session_token: str


class LoginRequest(BaseModel):
    player: str = Field(..., pattern="^(ansh|anisha)$")
    password: str = Field(..., min_length=1)


class CreateGameRequest(BaseModel):
    title: str | None = Field(default=None, max_length=80)
    color: Literal["w", "b", "auto"] = "auto"
    time_control: Literal["none", "10+0", "5+0", "3+0", "3+2", "10+5"] = "none"
    starting_fen: str | None = Field(default=None, max_length=120)
    is_chess960: bool = False


class UpdateGameSetupRequest(BaseModel):
    starting_fen: str = Field(..., min_length=10, max_length=120)
    is_chess960: bool = False


class MoveRequest(BaseModel):
    from_square: str = Field(..., min_length=2, max_length=2)
    to_square: str = Field(..., min_length=2, max_length=2)
    promotion: str | None = Field(default=None, pattern="^[qrbnQRBN]$")


class ChessMoveRecord(BaseModel):
    id: str
    move_number: int
    player_id: str
    player_slug: str
    player_name: str
    san: str
    fen_after: str
    created_at: str


class ChessGameSummary(BaseModel):
    session_id: str
    title: str | None = None
    status: str
    white_player: PlayerPublic
    black_player: PlayerPublic
    turn: str
    move_count: int
    winner_id: str | None = None
    result: str | None = None
    is_chess960: bool = False
    has_custom_setup: bool = False
    time_control: str | None = None
    initial_time_ms: int | None = None
    increment_ms: int | None = None
    white_time_ms: int | None = None
    black_time_ms: int | None = None
    turn_started_at: str | None = None
    clock_paused: bool = False
    clock_paused_by: PlayerPublic | None = None
    created_at: str
    updated_at: str


class ChessGameDetail(ChessGameSummary):
    starting_fen: str
    fen: str
    pgn: str
    moves: list[ChessMoveRecord]
    is_game_over: bool
    is_your_turn: bool
    your_color: str | None = None
    is_creator: bool = False
    server_now: str | None = None


class PlayerStats(BaseModel):
    player: PlayerPublic
    wins: int
    losses: int
    draws: int
    current_streak: int
    best_streak: int
    total_moves: int
    takebacks_used: int
    extras: dict


class HeadToHeadStats(BaseModel):
    total_games: int
    ansh_wins: int
    anisha_wins: int
    draws: int
    total_moves: int
    total_takebacks: int
    headline: str
    ansh: PlayerStats | None = None
    anisha: PlayerStats | None = None


DevNoteCategory = Literal["reminder", "idea", "bug", "note"]


class DevNote(BaseModel):
    id: str
    content: str
    category: DevNoteCategory
    author_slug: Literal["ansh", "anisha"] = "ansh"
    done: bool
    created_at: str
    updated_at: str


class CreateDevNoteRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=2000)
    category: DevNoteCategory = "reminder"


class UpdateDevNoteRequest(BaseModel):
    content: str | None = Field(default=None, min_length=1, max_length=2000)
    category: DevNoteCategory | None = None
    done: bool | None = None


class ReadArticle(BaseModel):
    id: str
    url: str
    title: str
    author: str | None = None
    source_name: str
    published_at: str | None = None
    excerpt: str | None = None
    image_url: str | None = None
    read_time_mins: int | None = None
    matched_topics: list[str] = Field(default_factory=list)


class DailyReadPlayerResponse(BaseModel):
    player: PlayerPublic
    is_read: bool = False
    read_at: str | None = None
    rating: int | None = None


class DailyReadBackupPick(BaseModel):
    article: ReadArticle
    why_picked: str | None = None
    discussion_prompts: list[str] = Field(default_factory=list)


class DailyReadDetail(BaseModel):
    id: str
    read_date: str
    article: ReadArticle
    why_picked: str | None = None
    discussion_prompts: list[str] = Field(default_factory=list)
    daily_picks: list[DailyReadBackupPick] = Field(default_factory=list)
    active_pick_index: int = 0
    backup_picks: list[DailyReadBackupPick] = Field(default_factory=list)
    swapped_count: int = 0
    swaps_remaining: int = 0
    can_swap: bool = False
    swap_locked_reason: str | None = None
    your_response: DailyReadPlayerResponse
    partner_response: DailyReadPlayerResponse
    both_read: bool = False
    streak: int = 0
    timezone: str = "America/Los_Angeles"


class DailyReadArchiveItem(BaseModel):
    id: str
    read_date: str
    article: ReadArticle
    why_picked: str | None = None
    discussion_prompts: list[str] = Field(default_factory=list)
    your_response: DailyReadPlayerResponse
    partner_response: DailyReadPlayerResponse
    both_read: bool = False


class ToggleReadRequest(BaseModel):
    is_read: bool | None = None


class SaveReadResponseRequest(BaseModel):
    rating: int = Field(..., ge=-1, le=1)


class SelectDailyPickRequest(BaseModel):
    index: int = Field(..., ge=0, le=5)
