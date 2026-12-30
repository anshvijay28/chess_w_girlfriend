"use client";

import { Chess } from "chess.js";
import {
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
import { ApiError, type ChessGameDetail, type Player } from "@/lib/api";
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
  return inc && inc !== "0" ? `${mins} min + ${inc}s` : `${mins} min`;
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

export default function ChessGamePage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const { player } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);
  // null = live board; 0 = starting position; 1..N = position after move N
  const [reviewIndex, setReviewIndex] = useState<number | null>(null);

  // Pre-game setup modal state (creator only, before move 1)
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
      setActionError(err instanceof ApiError ? err.message : "Could not take back move.");
    }
  }

  async function handleResign() {
    if (!confirm("Resign this game?")) return;
    setActionError(null);
    setReviewIndex(null);
    try {
      await resign();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Could not resign game.");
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

  const canEditPreGameSetup = Boolean(
    game && game.is_creator && game.move_count === 0 && !game.is_game_over
  );

  const outcome = useMemo(
    () => (game && game.is_game_over ? getGameOutcome(game) : null),
    [game]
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

  return (
    <AuthGuard>
      <AppShell title="Chess" compact>
        {isLoading && <p className="text-rose-600">Loading game...</p>}

        {game && topPlayer && bottomPlayer && (
          <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
            <section className="flex flex-col items-center">
              <div className="w-full max-w-[min(100vw-2rem,520px,calc(100dvh-13.5rem))]">
                <div className="mb-2">
                  <PlayerClockBar
                    name={topPlayer.display_name}
                    color={topColor}
                    isActiveTurn={!game.is_game_over && game.turn === topColor}
                    isWinner={outcome?.winner?.id === topPlayer.id}
                    isTimed={isTimed}
                    isPaused={isClockPaused}
                    timeMs={topColor === "w" ? game.white_time_ms : game.black_time_ms}
                    isClockRunning={clocksStarted && game.turn === topColor}
                    dataUpdatedAt={dataUpdatedAt}
                    onClockZero={handleClockZero}
                  />
                </div>

                <GameBoard
                  game={game}
                  overrideFen={reviewFen}
                  disabled={isMoving || isUndoing || game.is_game_over || isReviewing}
                  onMove={async (from, to, promotion) => {
                    setActionError(null);
                    try {
                      await makeMove({ from, to, promotion });
                    } catch (err) {
                      setActionError(
                        err instanceof ApiError ? err.message : "Could not send move."
                      );
                    }
                  }}
                  belowBoard={
                    <PlayerClockBar
                      name={bottomPlayer.display_name}
                      color={bottomColor}
                      isActiveTurn={!game.is_game_over && game.turn === bottomColor}
                      isWinner={outcome?.winner?.id === bottomPlayer.id}
                      isTimed={isTimed}
                      isPaused={isClockPaused}
                      timeMs={bottomColor === "w" ? game.white_time_ms : game.black_time_ms}
                      isClockRunning={clocksStarted && game.turn === bottomColor}
                      dataUpdatedAt={dataUpdatedAt}
                      onClockZero={handleClockZero}
                    />
                  }
                />

                {moveCount > 0 && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white/80 px-3 py-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={goFirst}
                        disabled={!canGoBack}
                        aria-label="First position"
                        title="Start position (Home)"
                        className="rounded-lg p-1.5 text-rose-800 transition hover:bg-rose-50 disabled:opacity-35"
                      >
                        <ChevronsLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={goPrev}
                        disabled={!canGoBack}
                        aria-label="Previous move"
                        title="Previous move (←)"
                        className="rounded-lg p-1.5 text-rose-800 transition hover:bg-rose-50 disabled:opacity-35"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={goNext}
                        disabled={!canGoForward}
                        aria-label="Next move"
                        title="Next move (→)"
                        className="rounded-lg p-1.5 text-rose-800 transition hover:bg-rose-50 disabled:opacity-35"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={goLive}
                        disabled={!canGoForward}
                        aria-label="Latest move"
                        title="Back to live (End)"
                        className="rounded-lg p-1.5 text-rose-800 transition hover:bg-rose-50 disabled:opacity-35"
                      >
                        <ChevronsRight className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-rose-700">
                        {isReviewing
                          ? currentViewIndex === 0
                            ? `Start · 0 / ${moveCount}`
                            : `Move ${currentViewIndex} / ${moveCount}`
                          : `Live · ${moveCount} ${moveCount === 1 ? "move" : "moves"}`}
                      </span>
                      {isReviewing && (
                        <button
                          type="button"
                          onClick={goLive}
                          className="rounded-full bg-rose-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-600"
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
                  className={`rounded-2xl border p-5 text-center shadow-sm ${
                    outcome.isDraw
                      ? "border-rose-200 bg-rose-50/90 text-rose-900"
                      : "border-amber-300 bg-gradient-to-br from-amber-50 via-white to-rose-50 text-rose-950"
                  }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    {outcome.isDraw ? (
                      <Handshake className="h-6 w-6 text-rose-500" />
                    ) : (
                      <Trophy className="h-6 w-6 text-amber-500" />
                    )}
                    <p className="font-display text-2xl font-semibold">
                      {outcome.isDraw
                        ? "It's a Draw!"
                        : `${outcome.winner!.display_name} wins!`}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-rose-700">
                    {outcome.isDraw
                      ? `${outcome.reason ? `Ended ${outcome.reason}` : "Draw"} · ${game.result ?? "1/2-1/2"}`
                      : `${outcome.winner!.id === game.white_player.id ? "White" : "Black"} won ${outcome.reason} · ${game.result ?? ""}`}
                  </p>
                </div>
              )}

              <div className="card-soft space-y-3">
                <Link
                  href="/chess"
                  className="inline-block text-xs font-medium text-rose-600 hover:text-rose-800"
                >
                  ← Back to lobby
                </Link>

                <div>
                  <h1 className="font-display text-xl text-rose-900">
                    {game.title ||
                      `${game.white_player.display_name} vs ${game.black_player.display_name}`}
                  </h1>
                  {game.title && (
                    <p className="mt-0.5 text-xs text-rose-600">
                      {game.white_player.display_name} vs {game.black_player.display_name}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-sm text-rose-700">
                  <span>
                    {game.is_game_over
                      ? `Game over · ${game.result ?? "finished"}`
                      : game.is_your_turn
                        ? "Your turn"
                        : `Waiting for ${opponent}...`}
                  </span>
                  {tcLabel && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                      <Clock className="h-3 w-3" />
                      {tcLabel}
                    </span>
                  )}
                  {game.is_chess960 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-medium text-purple-900">
                      <Dices className="h-3 w-3" />
                      Fischer Random
                    </span>
                  )}
                  {game.has_custom_setup && !game.is_chess960 && (
                    <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
                      Custom odds
                    </span>
                  )}
                </div>

                {canEditPreGameSetup && (
                  <button
                    type="button"
                    onClick={openPreGameSetup}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-medium text-rose-900 transition hover:bg-rose-100"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Edit starting pieces / Fischer Random
                  </button>
                )}

                {isTimed && !game.is_game_over && isClockPaused && (
                  <p className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-900">
                    <Pause className="h-3.5 w-3.5" />
                    Timer paused
                    {game.clock_paused_by
                      ? ` by ${game.clock_paused_by.display_name}`
                      : ""}
                  </p>
                )}

                {isTimed && !game.is_game_over && !isClockPaused && !clocksStarted && (
                  <p className="text-xs text-rose-500">
                    Clocks start after both players make their first move.
                  </p>
                )}

                {isTimed && !game.is_game_over && (
                  <button
                    type="button"
                    disabled={isTogglingClock}
                    onClick={() => void handleToggleClockPause()}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
                      isClockPaused
                        ? "border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200"
                        : "border-rose-200 bg-white text-rose-800 hover:bg-rose-50"
                    }`}
                  >
                    {isClockPaused ? (
                      <>
                        <Play className="h-3.5 w-3.5" />
                        {isTogglingClock ? "Resuming..." : "Resume timer"}
                      </>
                    ) : (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        {isTogglingClock ? "Pausing..." : "Pause timer"}
                      </>
                    )}
                  </button>
                )}

                {actionError && (
                  <p className="text-sm text-red-600">{actionError}</p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    className="btn-secondary flex-1 px-3 py-2 text-xs"
                    disabled={isUndoing || isMoving || game.is_game_over || game.move_count === 0}
                    onClick={() => void handleUndo()}
                  >
                    {isUndoing ? "Taking back..." : "Take back"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary px-3 py-2 text-xs text-red-700"
                    disabled={isResigning || game.is_game_over}
                    onClick={() => void handleResign()}
                  >
                    Resign
                  </button>
                </div>
              </div>

              <div className="card-soft">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg text-rose-900">Move history</h2>
                  {moveCount > 0 && (
                    <span className="text-xs text-rose-500">Click or use ← →</span>
                  )}
                </div>
                {game.moves.length === 0 ? (
                  <p className="mt-3 text-sm text-rose-600">
                    No moves yet. You or {opponent} can start.
                  </p>
                ) : (
                  <ol className="mt-3 max-h-64 space-y-1 overflow-y-auto text-sm text-rose-800">
                    {game.moves.map((move, idx) => {
                      const viewNum = idx + 1;
                      const isSelected = currentViewIndex === viewNum;
                      return (
                        <li key={move.id}>
                          <button
                            type="button"
                            onClick={() => goToMove(viewNum)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1 text-left transition ${
                              isSelected
                                ? "bg-rose-100 font-medium text-rose-950"
                                : "hover:bg-rose-50"
                            }`}
                          >
                            <span>
                              {move.move_number}. {move.player_name}:{" "}
                              <strong>{move.san}</strong>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </aside>
          </div>
        )}
        {showSetupModal && game && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/35 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pregame-setup-title"
            onClick={() => {
              if (!isUpdatingSetup) setShowSetupModal(false);
            }}
          >
            <div
              className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-rose-100 bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between">
                <h2
                  id="pregame-setup-title"
                  className="font-display text-xl text-rose-900"
                >
                  Pre-game board setup
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSetupModal(false)}
                  disabled={isUpdatingSetup}
                  aria-label="Close modal"
                  className="rounded-full p-1.5 text-rose-500 hover:bg-rose-50"
                >
                  <X className="h-5 w-5" />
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
                <p className="mt-3 text-sm text-red-600">{setupError}</p>
              )}

              <div className="mt-5 flex items-center justify-end gap-2">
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
