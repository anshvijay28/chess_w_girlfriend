"use client";

import { Chess } from "chess.js";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Dices,
  Handshake,
  Pause,
  Play,
  SlidersHorizontal,
  Trophy,
  X,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  type ChessGameDetail,
  type ChessMoveRecord,
  type Player,
} from "@/lib/api";
import {
  STANDARD_BACK_RANK,
  STANDARD_STARTING_FEN,
  buildPiecesFromBackRank,
  extractBackRankFromPieces,
  generateFischerRandomBackRank,
  parseFenToPieces,
  piecesToFen,
  type BackRankPiece,
  type PieceCode,
} from "@/lib/chess-setup";
import AppShell from "../../components/AppShell";
import AuthGuard from "../../components/AuthGuard";
import BoardSetupEditor from "../../components/BoardSetupEditor";
import GameBoard from "../../components/GameBoard";
import PlayerClockBar from "../../components/PlayerClockBar";
import { useAuth } from "../../hooks/useAuth";
import { useChessGame } from "../../hooks/useChessGame";

const STARTING_FEN = STANDARD_STARTING_FEN;

function formatTimeControlLabel(tc: string | null | undefined): string | null {
  if (!tc || tc === "none") return null;
  const [mins, inc] = tc.split("+");
  if (!mins) return tc;
  return inc && inc !== "0" ? `${mins}+${inc}` : `${mins}m`;
}

function getGameOutcome(game: ChessGameDetail): {
  winner: Player | null;
  loser: Player | null;
  isDraw: boolean;
  reason: string;
} {
  let winner: Player | null = null;
  let loser: Player | null = null;

  if (game.winner_id === game.white_player.id || game.result === "1-0") {
    winner = game.white_player;
    loser = game.black_player;
  } else if (game.winner_id === game.black_player.id || game.result === "0-1") {
    winner = game.black_player;
    loser = game.white_player;
  }

  const isDraw = game.result === "1/2-1/2" || (!winner && game.is_game_over);

  let reason = "";
  try {
    const chess = new Chess(game.fen);
    if (chess.isCheckmate()) {
      reason = "by checkmate";
    } else if (chess.isStalemate()) {
      reason = "by stalemate";
    } else if (chess.isInsufficientMaterial()) {
      reason = "by insufficient material";
    } else if (chess.isDraw()) {
      reason = "by draw";
    }
  } catch {
    // ignore FEN parse error
  }

  if (!reason && winner) {
    const timedOut =
      game.initial_time_ms != null &&
      ((winner.id === game.white_player.id && game.black_time_ms === 0) ||
        (winner.id === game.black_player.id && game.white_time_ms === 0));
    reason = timedOut ? "on time" : "by resignation";
  }

  return { winner, loser, isDraw, reason };
}

type MovePair = {
  fullMoveNumber: number;
  white?: { move: ChessMoveRecord; viewNum: number };
  black?: { move: ChessMoveRecord; viewNum: number };
};

function groupMovePairs(moves: ChessMoveRecord[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push({
      fullMoveNumber: Math.floor(i / 2) + 1,
      white: moves[i] ? { move: moves[i], viewNum: i + 1 } : undefined,
      black: moves[i + 1] ? { move: moves[i + 1], viewNum: i + 2 } : undefined,
    });
  }
  return pairs;
}

export default function ChessGamePage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const { player } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);

  const [showSetupModal, setShowSetupModal] = useState(false);
  const [setupBackRank, setSetupBackRank] =
    useState<BackRankPiece[]>(STANDARD_BACK_RANK);
  const [setupIsChess960, setSetupIsChess960] = useState(false);
  const [setupRemoved, setSetupRemoved] = useState<Set<string>>(() => new Set());
  const [setupError, setSetupError] = useState<string | null>(null);

  const {
    game,
    dataUpdatedAt,
    isLoading,
    refetch,
    makeMove,
    undoMove,
    resign,
    pauseClock,
    resumeClock,
    updateSetup,
    isMoving,
    isUndoing,
    isResigning,
    isTogglingClock,
    isUpdatingSetup,
  } = useChessGame(gameId, true);

  const handleClockZero = useCallback(() => {
    void refetch();
  }, [refetch]);

  const moveCount = game?.moves.length ?? 0;
  const effectiveReviewIndex =
    reviewIndex !== null && reviewIndex < moveCount ? reviewIndex : null;
  const isReviewing = effectiveReviewIndex !== null;
  const currentViewIndex = effectiveReviewIndex ?? moveCount;

  const reviewFen =
    isReviewing && game
      ? effectiveReviewIndex === 0
        ? game.starting_fen || STARTING_FEN
        : game.moves[effectiveReviewIndex - 1]?.fen_after ?? game.fen
      : null;

  const canGoBack = moveCount > 0 && currentViewIndex > 0;
  const canGoForward = isReviewing;

  const goFirst = useCallback(() => {
    if (moveCount > 0) setReviewIndex(0);
  }, [moveCount]);

  const goPrev = useCallback(() => {
    if (currentViewIndex > 0) {
      setReviewIndex(currentViewIndex - 1);
    }
  }, [currentViewIndex]);

  const goNext = useCallback(() => {
    if (!isReviewing) return;
    const next = currentViewIndex + 1;
    setReviewIndex(next >= moveCount ? null : next);
  }, [currentViewIndex, isReviewing, moveCount]);

  const goLive = useCallback(() => {
    setReviewIndex(null);
  }, []);

  const goToMove = useCallback(
    (moveIdx: number) => {
      if (moveIdx >= moveCount) {
        setReviewIndex(null);
      } else {
        setReviewIndex(Math.max(0, moveIdx));
      }
    },
    [moveCount]
  );

  useEffect(() => {
    if (moveCount === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "Home") {
        e.preventDefault();
        goFirst();
      } else if (e.key === "End") {
        e.preventDefault();
        goLive();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goFirst, goLive, goNext, goPrev, moveCount]);

  const opponent =
    game && player
      ? game.white_player.slug === player.slug
        ? game.black_player.display_name
        : game.white_player.display_name
      : "opponent";

  async function handleUndo() {
    setActionError(null);
    setReviewIndex(null);
    try {
      await undoMove();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not take back move."
      );
    }
  }

  async function handleResign() {
    if (!confirm("Resign this game?")) return;
    setActionError(null);
    setReviewIndex(null);
    try {
      await resign();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not resign game."
      );
    }
  }

  async function handleToggleClockPause() {
    if (!game) return;
    setActionError(null);
    try {
      if (game.clock_paused) {
        await resumeClock();
      } else {
        await pauseClock();
      }
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : "Could not update timer."
      );
    }
  }

  function openPreGameSetup() {
    if (!game) return;
    const currentPieces = parseFenToPieces(game.starting_fen || STARTING_FEN);
    const backRank = extractBackRankFromPieces(currentPieces);
    const fullBase = buildPiecesFromBackRank(backRank);
    const removed = new Set<string>();
    for (const sq of Object.keys(fullBase)) {
      if (!currentPieces[sq]) {
        removed.add(sq);
      }
    }
    setSetupBackRank(backRank);
    setSetupIsChess960(Boolean(game.is_chess960));
    setSetupRemoved(removed);
    setSetupError(null);
    setShowSetupModal(true);
  }

  const setupBasePieces = useMemo(
    () => buildPiecesFromBackRank(setupBackRank),
    [setupBackRank]
  );

  async function handleSavePreGameSetup() {
    const activePieces: Record<string, PieceCode> = {};
    for (const [sq, piece] of Object.entries(setupBasePieces)) {
      if (!setupRemoved.has(sq)) {
        activePieces[sq] = piece;
      }
    }
    setSetupError(null);
    try {
      await updateSetup({
        startingFen: piecesToFen(activePieces, setupIsChess960),
        isChess960: setupIsChess960,
      });
      setShowSetupModal(false);
    } catch (err) {
      setSetupError(
        err instanceof ApiError ? err.message : "Could not update starting pieces."
      );
    }
  }

  const outcome = useMemo(
    () => (game && game.is_game_over ? getGameOutcome(game) : null),
    [game]
  );

  const movePairs = useMemo(
    () => (game ? groupMovePairs(game.moves) : []),
    [game]
  );

  const canEditPreGameSetup = Boolean(
    game && game.is_creator && game.move_count === 0 && !game.is_game_over
  );

  const isTimed = game?.initial_time_ms != null;
  const isClockPaused = Boolean(game?.clock_paused);
  const tcLabel = formatTimeControlLabel(game?.time_control);
  const clocksStarted = Boolean(
    game && !game.is_game_over && !isClockPaused && game.turn_started_at
  );

  const bottomColor: "w" | "b" = game?.your_color === "b" ? "b" : "w";
  const topColor: "w" | "b" = bottomColor === "w" ? "b" : "w";

  const topPlayer =
    game && (topColor === "w" ? game.white_player : game.black_player);
  const bottomPlayer =
    game && (bottomColor === "w" ? game.white_player : game.black_player);

  const myPlayerId =
    game?.your_color === "w"
      ? game.white_player.id
      : game?.your_color === "b"
        ? game.black_player.id
        : null;
  const lastMove =
    game && game.moves.length > 0 ? game.moves[game.moves.length - 1] : null;
  const canTakeBack = Boolean(
    game &&
      !game.is_game_over &&
      myPlayerId &&
      lastMove &&
      lastMove.player_id === myPlayerId &&
      !game.is_your_turn
  );

  return (
    <AuthGuard>
      <AppShell title="Chess" compact>
        {isLoading && (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
            <div className="mx-auto aspect-square w-full max-w-[520px] skeleton" />
            <div className="space-y-4">
              <div className="skeleton h-40 w-full" />
              <div className="skeleton h-56 w-full" />
            </div>
          </div>
        )}

        {game && topPlayer && bottomPlayer && (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
            <section className="flex flex-col items-center">
              <div className="w-full max-w-[min(100vw-2rem,540px,calc(100svh-13rem))]">
                <div className="mb-2">
                  <PlayerClockBar
                    name={topPlayer.display_name}
                    color={topColor}
                    isActiveTurn={!game.is_game_over && game.turn === topColor}
                    isWinner={outcome?.winner?.id === topPlayer.id}
                    isTimed={isTimed}
                    isPaused={isClockPaused}
                    timeMs={
                      topColor === "w" ? game.white_time_ms : game.black_time_ms
                    }
                    isClockRunning={clocksStarted && game.turn === topColor}
                    dataUpdatedAt={dataUpdatedAt}
                    onClockZero={handleClockZero}
                  />
                </div>

                <GameBoard
                  game={game}
                  overrideFen={reviewFen}
                  disabled={
                    isMoving || isUndoing || game.is_game_over || isReviewing
                  }
                  onMove={async (from, to, promotion) => {
                    setActionError(null);
                    try {
                      await makeMove({ from, to, promotion });
                    } catch (err) {
                      setActionError(
                        err instanceof ApiError
                          ? err.message
                          : "Could not send move."
                      );
                    }
                  }}
                  belowBoard={
                    <PlayerClockBar
                      name={bottomPlayer.display_name}
                      color={bottomColor}
                      isActiveTurn={
                        !game.is_game_over && game.turn === bottomColor
                      }
                      isWinner={outcome?.winner?.id === bottomPlayer.id}
                      isTimed={isTimed}
                      isPaused={isClockPaused}
                      timeMs={
                        bottomColor === "w"
                          ? game.white_time_ms
                          : game.black_time_ms
                      }
                      isClockRunning={clocksStarted && game.turn === bottomColor}
                      dataUpdatedAt={dataUpdatedAt}
                      onClockZero={handleClockZero}
                    />
                  }
                />

                {moveCount > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={goFirst}
                        disabled={!canGoBack}
                        aria-label="First position"
                        title="Start position (Home)"
                        className="rounded-md p-1.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ChevronsLeft className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={goPrev}
                        disabled={!canGoBack}
                        aria-label="Previous move"
                        title="Previous move (Left arrow)"
                        className="rounded-md p-1.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={goNext}
                        disabled={!canGoForward}
                        aria-label="Next move"
                        title="Next move (Right arrow)"
                        className="rounded-md p-1.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={goLive}
                        disabled={!canGoForward}
                        aria-label="Latest move"
                        title="Back to live (End)"
                        className="rounded-md p-1.5 text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)] disabled:opacity-30"
                      >
                        <ChevronsRight className="h-4 w-4" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono text-[var(--fg-muted)]">
                        {isReviewing
                          ? currentViewIndex === 0
                            ? `Start (0/${moveCount})`
                            : `Move ${currentViewIndex}/${moveCount}`
                          : `Live (${moveCount})`}
                      </span>
                      {isReviewing && (
                        <button
                          type="button"
                          onClick={goLive}
                          className="btn-primary px-2.5 py-1 text-xs"
                        >
                          Back to live
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </section>

            <aside className="space-y-4">
              {game.is_game_over && outcome && (
                <div
                  className="rounded-xl border p-5 text-center"
                  style={
                    outcome.isDraw
                      ? {
                          background: "var(--surface)",
                          borderColor: "var(--border-strong)",
                        }
                      : {
                          background: "var(--warn-bg)",
                          borderColor: "var(--warn-border)",
                        }
                  }
                >
                  <div className="flex items-center justify-center gap-2">
                    {outcome.isDraw ? (
                      <Handshake
                        className="h-5 w-5 text-[var(--fg-muted)]"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Trophy
                        className="h-5 w-5"
                        style={{ color: "var(--warn-fg)" }}
                        strokeWidth={1.75}
                      />
                    )}
                    <p className="text-xl font-semibold tracking-tight text-[var(--fg)]">
                      {outcome.isDraw
                        ? "Draw"
                        : `${outcome.winner!.display_name} wins`}
                    </p>
                  </div>
                  <p className="mt-1 font-mono text-xs text-[var(--fg-muted)]">
                    {outcome.isDraw
                      ? `${outcome.reason ? `Ended ${outcome.reason}` : "Draw"}, ${game.result ?? "1/2-1/2"}`
                      : `${outcome.winner!.id === game.white_player.id ? "White" : "Black"} won ${outcome.reason}, ${game.result ?? ""}`}
                  </p>
                </div>
              )}

              <div className="surface-card space-y-3.5 p-5">
                <Link
                  href="/chess"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                  Back to lobby
                </Link>

                <div>
                  <h1 className="text-lg font-semibold tracking-tight text-[var(--fg)]">
                    {game.title ||
                      `${game.white_player.display_name} vs ${game.black_player.display_name}`}
                  </h1>
                  {game.title && (
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                      {game.white_player.display_name} vs{" "}
                      {game.black_player.display_name}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-medium text-[var(--fg)]">
                    {game.is_game_over
                      ? `Finished (${game.result ?? "done"})`
                      : game.is_your_turn
                        ? "Your turn"
                        : `Waiting for ${opponent}`}
                  </span>
                  {tcLabel && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--fg-muted)]">
                      <Clock className="h-3 w-3" strokeWidth={1.75} />
                      {tcLabel}
                    </span>
                  )}
                  {game.is_chess960 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-fg)]">
                      <Dices className="h-3 w-3" strokeWidth={1.75} />
                      Chess960
                    </span>
                  )}
                  {game.has_custom_setup && !game.is_chess960 && (
                    <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-fg)]">
                      Custom odds
                    </span>
                  )}
                </div>

                {canEditPreGameSetup && (
                  <button
                    type="button"
                    onClick={openPreGameSetup}
                    className="btn-secondary w-full text-xs"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Edit starting pieces / Chess960
                  </button>
                )}

                {isTimed && !game.is_game_over && isClockPaused && (
                  <p
                    className="inline-flex w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                    style={{
                      background: "var(--warn-bg)",
                      borderColor: "var(--warn-border)",
                      color: "var(--warn-fg)",
                    }}
                  >
                    <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
                    Timer paused
                    {game.clock_paused_by
                      ? ` by ${game.clock_paused_by.display_name}`
                      : ""}
                  </p>
                )}

                {isTimed &&
                  !game.is_game_over &&
                  !isClockPaused &&
                  !clocksStarted && (
                    <p className="text-xs text-[var(--fg-subtle)]">
                      Clocks start after both players make their first move.
                    </p>
                  )}

                {isTimed && !game.is_game_over && (
                  <button
                    type="button"
                    disabled={isTogglingClock}
                    onClick={() => void handleToggleClockPause()}
                    className={
                      isClockPaused
                        ? "btn-primary w-full text-xs"
                        : "btn-secondary w-full text-xs"
                    }
                  >
                    {isClockPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {isTogglingClock ? "Resuming..." : "Resume timer"}
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
                        {isTogglingClock ? "Pausing..." : "Pause timer"}
                      </>
                    )}
                  </button>
                )}

                {actionError && (
                  <p className="text-xs font-medium text-[var(--danger-fg)]">
                    {actionError}
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-3">
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    disabled={isUndoing || isMoving || !canTakeBack}
                    title={
                      canTakeBack
                        ? "Take back your last move"
                        : "You can only take back your own last move"
                    }
                    onClick={() => void handleUndo()}
                  >
                    {isUndoing ? "Undoing..." : "Take back"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs"
                    style={{ color: "var(--danger-fg)" }}
                    disabled={isResigning || game.is_game_over}
                    onClick={() => void handleResign()}
                  >
                    Resign
                  </button>
                </div>
              </div>

              <div className="surface-card overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
                  <h2 className="text-sm font-semibold text-[var(--fg)]">
                    Move history
                  </h2>
                  {moveCount > 0 && (
                    <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                      Keys: Left / Right
                    </span>
                  )}
                </div>

                {movePairs.length === 0 ? (
                  <p className="px-4 py-5 text-xs text-[var(--fg-muted)]">
                    No moves yet. White moves first.
                  </p>
                ) : (
                  <div className="max-h-64 overflow-y-auto p-2">
                    <ol className="space-y-0.5 font-mono text-xs">
                      {movePairs.map((pair) => (
                        <li
                          key={pair.fullMoveNumber}
                          className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1"
                        >
                          <span className="pl-1.5 text-[var(--fg-subtle)] tabular-nums">
                            {pair.fullMoveNumber}.
                          </span>
                          {pair.white ? (
                            <button
                              type="button"
                              onClick={() => goToMove(pair.white!.viewNum)}
                              className="rounded-md px-2 py-1 text-left font-medium transition-colors"
                              style={
                                currentViewIndex === pair.white.viewNum
                                  ? {
                                      background: "var(--accent-soft)",
                                      color: "var(--accent-fg)",
                                    }
                                  : {
                                      color: "var(--fg)",
                                    }
                              }
                            >
                              {pair.white.move.san}
                            </button>
                          ) : (
                            <span />
                          )}
                          {pair.black ? (
                            <button
                              type="button"
                              onClick={() => goToMove(pair.black!.viewNum)}
                              className="rounded-md px-2 py-1 text-left font-medium transition-colors"
                              style={
                                currentViewIndex === pair.black.viewNum
                                  ? {
                                      background: "var(--accent-soft)",
                                      color: "var(--accent-fg)",
                                    }
                                  : {
                                      color: "var(--fg)",
                                    }
                              }
                            >
                              {pair.black.move.san}
                            </button>
                          ) : (
                            <span />
                          )}
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {showSetupModal && game && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pregame-setup-title"
            onClick={() => {
              if (!isUpdatingSetup) setShowSetupModal(false);
            }}
          >
            <div
              className="surface-card max-h-[90dvh] w-full max-w-md overflow-y-auto p-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h2
                  id="pregame-setup-title"
                  className="text-base font-semibold text-[var(--fg)]"
                >
                  Pre-game board setup
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSetupModal(false)}
                  disabled={isUpdatingSetup}
                  aria-label="Close modal"
                  className="rounded-lg p-1.5 text-[var(--fg-muted)] hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              </div>

              <BoardSetupEditor
                basePieces={setupBasePieces}
                removedSquares={setupRemoved}
                isChess960={setupIsChess960}
                orientation={bottomColor === "b" ? "black" : "white"}
                whiteLabel={game.white_player.display_name}
                blackLabel={game.black_player.display_name}
                onToggleSquare={(square) =>
                  setSetupRemoved((prev) => {
                    const next = new Set(prev);
                    if (next.has(square)) next.delete(square);
                    else next.add(square);
                    return next;
                  })
                }
                onFischerRandom={() => {
                  setSetupBackRank(generateFischerRandomBackRank());
                  setSetupIsChess960(true);
                  setSetupRemoved(new Set());
                }}
                onReset={() => {
                  setSetupBackRank(STANDARD_BACK_RANK);
                  setSetupIsChess960(false);
                  setSetupRemoved(new Set());
                }}
              />

              {setupError && (
                <p className="mt-3 text-xs font-medium text-[var(--danger-fg)]">
                  {setupError}
                </p>
              )}

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
                <button
                  type="button"
                  onClick={() => setShowSetupModal(false)}
                  disabled={isUpdatingSetup}
                  className="btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isUpdatingSetup}
                  onClick={() => void handleSavePreGameSetup()}
                  className="btn-primary"
                >
                  {isUpdatingSetup ? "Saving..." : "Apply setup"}
                </button>
              </div>
            </div>
          </div>
        )}
      </AppShell>
    </AuthGuard>
  );
}
