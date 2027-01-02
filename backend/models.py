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


TangoDifficulty = Literal["easy", "medium", "hard"]
TangoMode = Literal["versus", "solo"]
TangoStatus = Literal[
    "waiting", "countdown", "active", "settling", "finished", "abandoned"
]
TangoResult = Literal["p1_win", "p2_win", "draw", "solo_complete", "abandoned"]
TangoTimingSource = Literal["client_verified", "server_clamped"]


class TangoEdge(BaseModel):
    r: int = Field(..., ge=0, le=5)
    c: int = Field(..., ge=0, le=5)
    dir: Literal["h", "v"]
    kind: Literal["=", "x"]


class TangoPuzzleMeta(BaseModel):
    given_count: int
    eq_count: int
    x_count: int
    max_tier_used: int
    seed: int
    generator_version: int = 1


class TangoPuzzle(BaseModel):
    size: Literal[6] = 6
    difficulty: TangoDifficulty
    givens: str = Field(..., min_length=36, max_length=36, pattern="^[SM.]{36}$")
    edges: list[TangoEdge]
    meta: TangoPuzzleMeta


class TangoTimeResponse(BaseModel):
    server_now_ms: int


class CreateTangoMatchRequest(BaseModel):
    mode: TangoMode = "versus"
    difficulty: TangoDifficulty = "medium"
    title: str | None = Field(default=None, max_length=80)


class TangoReadyRequest(BaseModel):
    ready: bool


class TangoProgressRequest(BaseModel):
    filled_count: int = Field(..., ge=0, le=36)


class TangoSubmitRequest(BaseModel):
    grid: str = Field(..., min_length=36, max_length=36, pattern="^[SM]{36}$")
    client_elapsed_ms: int | None = Field(default=None, ge=0)


class TangoRematchResponse(BaseModel):
    rematch_session_id: str


class TangoPlayerState(BaseModel):
    player: PlayerPublic
    ready: bool = False
    online: bool = False
    filled_count: int = 0
    finished: bool = False
    forfeited: bool = False
    elapsed_ms: int | None = None
    timing_source: TangoTimingSource | None = None


class TangoMatchState(BaseModel):
    session_id: str
    title: str | None = None
    mode: TangoMode
    difficulty: TangoDifficulty
    status: TangoStatus
    version: int
    server_now_ms: int
    starts_at_ms: int | None = None
    settle_at_ms: int | None = None
    your_board_fetched_at_ms: int | None = None
    you: TangoPlayerState
    opponent: TangoPlayerState | None = None
    winner_id: str | None = None
    result: TangoResult | None = None
    margin_ms: int | None = None
    rematch_session_id: str | None = None


class TangoMatchDetail(TangoMatchState):
    puzzle: TangoPuzzle | None = None
    solution: str | None = None


class TangoRevealResponse(BaseModel):
    revealed: bool
    retry_after_ms: int | None = None
    server_now_ms: int
    board_fetched_at_ms: int | None = None
    puzzle: TangoPuzzle | None = None
    match: TangoMatchState


class TangoMatchSummary(BaseModel):
    session_id: str
    title: str | None = None
    mode: TangoMode
    difficulty: TangoDifficulty
    status: TangoStatus
    created_at: str
    finished_at: str | None = None
    winner_id: str | None = None
    winner_slug: str | None = None
    result: TangoResult | None = None
    margin_ms: int | None = None
    p1_slug: str
    p1_name: str
    p1_elapsed_ms: int | None = None
    p2_slug: str | None = None
    p2_name: str | None = None
    p2_elapsed_ms: int | None = None


class TangoPlayerStats(BaseModel):
    player: PlayerPublic
    wins: int
    losses: int
    draws: int
    current_streak: int
    best_streak: int
    best_time_ms: int | None = None
    avg_time_ms: int | None = None
    total_solves: int = 0


class TangoHeadToHeadStats(BaseModel):
    players: list[TangoPlayerStats]
    total_matches: int
    draws: int
    fastest_time_ms: int | None = None
    fastest_player_slug: str | None = None
    active_match_id: str | None = None
    active_match_status: TangoStatus | None = None


# ---------------------------------------------------------------------------
# Shared Wishlist Models
# ---------------------------------------------------------------------------

WishlistPriority = Literal["high", "medium", "low"]


class WishlistItem(BaseModel):
    id: str
    owner_slug: Literal["ansh", "anisha"]
    title: str
    url: str | None = None
    price: str | None = None
    notes: str | None = None
    priority: WishlistPriority = "medium"
    received: bool = False
    purchased: bool | None = None
    purchased_at: str | None = None
    created_at: str
    updated_at: str


class WishlistOverview(BaseModel):
    mine: list[WishlistItem]
    partner: list[WishlistItem]
    my_slug: Literal["ansh", "anisha"]
    my_name: str
    partner_slug: Literal["ansh", "anisha"]
    partner_name: str


class CreateWishlistItemRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    url: str | None = Field(default=None, max_length=1000)
    price: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=600)
    priority: WishlistPriority = "medium"


class UpdateWishlistItemRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=160)
    url: str | None = Field(default=None, max_length=1000)
    price: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=600)
    priority: WishlistPriority | None = None
    received: bool | None = None


class SetWishlistPurchasedRequest(BaseModel):
    purchased: bool
