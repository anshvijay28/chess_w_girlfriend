"""Thin wrapper around python-chess — no custom engine logic."""

from __future__ import annotations

from io import StringIO
import random
from typing import Any

import chess
import chess.pgn


STARTING_FEN = chess.STARTING_FEN


def generate_fischer_random_fen(position_id: int | None = None) -> str:
    pos = random.randint(0, 959) if position_id is None else position_id % 960
    return chess.Board.from_chess960_pos(pos).fen()


def normalize_starting_fen(fen: str, *, is_chess960: bool = False) -> str:
    """Validate a custom starting FEN and normalize castling rights to match intact pieces."""
    raw = (fen or "").strip()
    if not raw:
        return STARTING_FEN
    try:
        board = chess.Board(raw, chess960=is_chess960)
    except ValueError as exc:
        raise ValueError("Invalid starting board position") from exc

    board.turn = chess.WHITE
    board.ep_square = None
    board.halfmove_clock = 0
    board.fullmove_number = 1

    # Recompute legal castling rights from actual kings and rooks on rank 1 / rank 8
    castling_chars: list[str] = []
    if is_chess960:
        w_king = board.king(chess.WHITE)
        if w_king is not None and chess.square_rank(w_king) == 0:
            wk_file = chess.square_file(w_king)
            w_rooks = [
                chess.square_file(sq)
                for sq in board.pieces(chess.ROOK, chess.WHITE)
                if chess.square_rank(sq) == 0
            ]
            if any(f > wk_file for f in w_rooks):
                castling_chars.append("K")
            if any(f < wk_file for f in w_rooks):
                castling_chars.append("Q")

        b_king = board.king(chess.BLACK)
        if b_king is not None and chess.square_rank(b_king) == 7:
            bk_file = chess.square_file(b_king)
            b_rooks = [
                chess.square_file(sq)
                for sq in board.pieces(chess.ROOK, chess.BLACK)
                if chess.square_rank(sq) == 7
            ]
            if any(f > bk_file for f in b_rooks):
                castling_chars.append("k")
            if any(f < bk_file for f in b_rooks):
                castling_chars.append("q")
    else:
        if board.piece_at(chess.E1) == chess.Piece(chess.KING, chess.WHITE):
            if board.piece_at(chess.H1) == chess.Piece(chess.ROOK, chess.WHITE):
                castling_chars.append("K")
            if board.piece_at(chess.A1) == chess.Piece(chess.ROOK, chess.WHITE):
                castling_chars.append("Q")
        if board.piece_at(chess.E8) == chess.Piece(chess.KING, chess.BLACK):
            if board.piece_at(chess.H8) == chess.Piece(chess.ROOK, chess.BLACK):
                castling_chars.append("k")
            if board.piece_at(chess.A8) == chess.Piece(chess.ROOK, chess.BLACK):
                castling_chars.append("q")

    board.set_castling_fen("".join(castling_chars) or "-")

    if not board.is_valid():
        raise ValueError(
            "Invalid starting position — both sides must keep their king and cannot start in illegal check."
        )
    if board.is_game_over():
        raise ValueError("Starting position is already game over.")

    return board.fen()


def board_from_fen(fen: str, *, is_chess960: bool = False) -> chess.Board:
    return chess.Board(fen, chess960=is_chess960)


def board_from_sans(
    sans: list[str],
    *,
    starting_fen: str = STARTING_FEN,
    is_chess960: bool = False,
) -> chess.Board:
    board = chess.Board(starting_fen or STARTING_FEN, chess960=is_chess960)
    for san in sans:
        board.push_san(san)
    return board


def board_from_pgn(pgn: str, *, is_chess960: bool = False) -> chess.Board:
    if not pgn.strip():
        return chess.Board(chess960=is_chess960)
    game = chess.pgn.read_game(StringIO(pgn))
    if game is None:
        return chess.Board(chess960=is_chess960)
    board = game.board()
    if is_chess960 and not board.chess960:
        board = chess.Board(board.fen(), chess960=True)
    for move in game.mainline_moves():
        board.push(move)
    return board


def reconstruct_board(
    fen: str,
    *,
    pgn: str = "",
    sans: list[str] | None = None,
    starting_fen: str = STARTING_FEN,
    is_chess960: bool = False,
) -> chess.Board:
    if sans is not None:
        try:
            board = board_from_sans(
                sans, starting_fen=starting_fen or STARTING_FEN, is_chess960=is_chess960
            )
            if board.fen() == fen:
                return board
        except ValueError:
            pass

    if pgn.strip():
        try:
            board = board_from_pgn(pgn, is_chess960=is_chess960)
            if board.fen() == fen:
                return board
        except ValueError:
            pass

    return board_from_fen(fen, is_chess960=is_chess960)


def _resolve_move(
    board: chess.Board,
    from_square: str,
    to_square: str,
    promotion: str | None = None,
) -> chess.Move:
    uci = f"{from_square}{to_square}"
    if promotion:
        uci += promotion.lower()
    try:
        move = chess.Move.from_uci(uci)
    except ValueError as exc:
        raise ValueError("Invalid move format") from exc
    if move in board.legal_moves:
        return move

    # In Chess960, python-chess encodes castling as King -> own Rook,
    # so also accept dragging King to standard castling target squares (g1/c1 or g8/c8).
    if board.chess960 and not promotion:
        from_sq = chess.parse_square(from_square)
        to_sq = chess.parse_square(to_square)
        piece = board.piece_at(from_sq)
        if piece and piece.piece_type == chess.KING:
            is_white = piece.color == chess.WHITE
            kingside_target = chess.G1 if is_white else chess.G8
            queenside_target = chess.C1 if is_white else chess.C8
            for candidate in board.legal_moves:
                if not board.is_castling(candidate):
                    continue
                if to_sq == kingside_target and board.is_kingside_castling(candidate):
                    return candidate
                if to_sq == queenside_target and board.is_queenside_castling(candidate):
                    return candidate

    raise ValueError("Illegal move")


def apply_move(
    fen: str,
    from_square: str,
    to_square: str,
    promotion: str | None = None,
    *,
    pgn: str = "",
    sans: list[str] | None = None,
    starting_fen: str = STARTING_FEN,
    is_chess960: bool = False,
) -> dict[str, Any]:
    board = reconstruct_board(
        fen,
        pgn=pgn,
        sans=sans,
        starting_fen=starting_fen or STARTING_FEN,
        is_chess960=is_chess960,
    )
    move = _resolve_move(board, from_square, to_square, promotion)
    san = board.san(move)
    board.push(move)
    return _snapshot(board, san=san)


def undo_last_move(
    pgn: str = "",
    *,
    sans: list[str] | None = None,
    starting_fen: str = STARTING_FEN,
    is_chess960: bool = False,
) -> dict[str, Any]:
    board: chess.Board | None = None
    if sans:
        try:
            board = board_from_sans(
                sans, starting_fen=starting_fen or STARTING_FEN, is_chess960=is_chess960
            )
        except ValueError:
            board = None
    if board is None:
        board = board_from_pgn(pgn, is_chess960=is_chess960)
    if not board.move_stack:
        raise ValueError("No moves to undo")
    board.pop()
    return _snapshot(board)


def export_pgn(board: chess.Board) -> str:
    game = chess.pgn.Game.from_board(board)
    is_standard_root = not board.chess960 and board.root().fen() == STARTING_FEN
    exporter = chess.pgn.StringExporter(
        headers=not is_standard_root, variations=False, comments=False
    )
    return game.accept(exporter).strip()


def game_over_info(
    fen: str,
    sans: list[str] | None = None,
    *,
    starting_fen: str = STARTING_FEN,
    is_chess960: bool = False,
) -> dict[str, Any]:
    board = reconstruct_board(
        fen, sans=sans, starting_fen=starting_fen or STARTING_FEN, is_chess960=is_chess960
    )
    if not board.is_game_over():
        return {"is_game_over": False, "result": None, "reason": None}
    return {
        "is_game_over": True,
        "result": board.result(claim_draw=True),
        "reason": _end_reason(board),
    }


def _snapshot(board: chess.Board, *, san: str | None = None) -> dict[str, Any]:
    over = board.is_game_over()
    return {
        "fen": board.fen(),
        "pgn": export_pgn(board),
        "san": san,
        "turn": "w" if board.turn == chess.WHITE else "b",
        "is_game_over": over,
        "result": board.result(claim_draw=True) if over else None,
        "reason": _end_reason(board) if over else None,
    }


def _end_reason(board: chess.Board) -> str:
    if board.is_checkmate():
        return "checkmate"
    if board.is_stalemate():
        return "stalemate"
    if board.is_insufficient_material():
        return "insufficient_material"
    if board.can_claim_draw():
        return "draw"
    return "finished"
