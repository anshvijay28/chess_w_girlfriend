"""Thin wrapper around python-chess — no custom engine logic."""

from __future__ import annotations

import chess
import chess.pgn
from io import StringIO
from typing import Any


STARTING_FEN = chess.STARTING_FEN


def board_from_fen(fen: str) -> chess.Board:
    return chess.Board(fen)


def board_from_pgn(pgn: str) -> chess.Board:
    if not pgn.strip():
        return chess.Board()
    game = chess.pgn.read_game(StringIO(pgn))
    if game is None:
        return chess.Board()
    board = game.board()
    for move in game.mainline_moves():
        board.push(move)
    return board


def apply_move(
    fen: str, from_square: str, to_square: str, promotion: str | None = None
) -> dict[str, Any]:
    board = board_from_fen(fen)
    uci = f"{from_square}{to_square}"
    if promotion:
        uci += promotion.lower()
    move = chess.Move.from_uci(uci)
    if move not in board.legal_moves:
        raise ValueError("Illegal move")
    san = board.san(move)
    board.push(move)
    return _snapshot(board, san=san)


def undo_last_move(pgn: str) -> dict[str, Any]:
    board = board_from_pgn(pgn)
    if not board.move_stack:
        raise ValueError("No moves to undo")
    board.pop()
    return _snapshot(board)


def export_pgn(board: chess.Board) -> str:
    game = chess.pgn.Game()
    node = game
    replay = chess.Board()
    for move in board.move_stack:
        node = node.add_variation(move)
        replay.push(move)
    exporter = chess.pgn.StringExporter(headers=False, variations=False, comments=False)
    return game.accept(exporter).strip()


def game_over_info(fen: str) -> dict[str, Any]:
    board = board_from_fen(fen)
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
