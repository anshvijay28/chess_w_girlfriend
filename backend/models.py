from pydantic import BaseModel, Field


class PlayerPublic(BaseModel):
    id: str
    slug: str
    display_name: str


class LoginRequest(BaseModel):
    player: str = Field(..., pattern="^(ansh|anisha)$")
    password: str = Field(..., min_length=1)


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
    status: str
    white_player: PlayerPublic
    black_player: PlayerPublic
    turn: str
    move_count: int
    winner_id: str | None = None
    result: str | None = None
    created_at: str
    updated_at: str


class ChessGameDetail(ChessGameSummary):
    fen: str
    pgn: str
    moves: list[ChessMoveRecord]
    is_game_over: bool
    is_your_turn: bool
    your_color: str | None = None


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
