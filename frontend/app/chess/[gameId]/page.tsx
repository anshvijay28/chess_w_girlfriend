"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ApiError } from "@/lib/api";
import AppShell from "../../components/AppShell";
import AuthGuard from "../../components/AuthGuard";
import GameBoard from "../../components/GameBoard";
import { useAuth } from "../../hooks/useAuth";
import { useChessGame } from "../../hooks/useChessGame";

export default function ChessGamePage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const { player } = useAuth();
  const {
    game,
    isLoading,
    makeMove,
    undoMove,
    resign,
    isMoving,
    isUndoing,
    isResigning,
  } = useChessGame(gameId, true);

  const opponent =
    game && player
      ? game.white_player.slug === player.slug
        ? game.black_player.display_name
        : game.white_player.display_name
      : "your love";

  return (
    <AuthGuard>
      <AppShell title="Chess">
        <div className="mb-4">
          <Link href="/chess" className="text-sm text-rose-600 hover:text-rose-800">
            ← Back to lobby
          </Link>
        </div>

        {isLoading && <p className="text-rose-600">Loading game...</p>}

        {game && (
          <div className="grid gap-8 lg:grid-cols-[1fr_300px]">
            <section className="flex flex-col items-center">
              <div className="mb-4 text-center">
                <h1 className="font-display text-2xl text-rose-900">
                  {game.white_player.display_name} vs {game.black_player.display_name}
                </h1>
                <p className="mt-1 text-sm text-rose-700">
                  {game.is_game_over
                    ? `Game over · ${game.result ?? "finished"}`
                    : game.is_your_turn
                      ? "Your turn"
                      : `Waiting for ${opponent}...`}
                </p>
              </div>

              <GameBoard
                game={game}
                disabled={isMoving || game.is_game_over}
                onMove={async (from, to, promotion) => {
                  try {
                    await makeMove({ from, to, promotion });
                  } catch (err) {
                    if (err instanceof ApiError) {
                      alert(err.message);
                    }
                  }
                }}
              />

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isUndoing || game.is_game_over || game.move_count === 0}
                  onClick={() => void undoMove()}
                >
                  {isUndoing ? "Taking back..." : "Take back last move"}
                </button>
                <button
                  type="button"
                  className="btn-secondary text-red-700"
                  disabled={isResigning || game.is_game_over}
                  onClick={() => {
                    if (confirm("Resign this game?")) void resign();
                  }}
                >
                  Resign
                </button>
              </div>
            </section>

            <aside className="card-soft h-fit">
              <h2 className="font-display text-lg text-rose-900">Move history</h2>
              {game.moves.length === 0 ? (
                <p className="mt-3 text-sm text-rose-600">No moves yet. You or {opponent} can start.</p>
              ) : (
                <ol className="mt-3 max-h-80 space-y-1 overflow-y-auto text-sm text-rose-800">
                  {game.moves.map((move) => (
                    <li key={move.id}>
                      {move.move_number}. {move.player_name}: <strong>{move.san}</strong>
                    </li>
                  ))}
                </ol>
              )}

              {game.is_game_over && (
                <div className="mt-6 rounded-xl bg-rose-50 p-4 text-center text-sm text-rose-800">
                  {game.result === "1/2-1/2"
                    ? "A draw — still cute."
                    : "Checkmate! Someone owes the other a victory hug."}
                </div>
              )}
            </aside>
          </div>
        )}
      </AppShell>
    </AuthGuard>
  );
}
