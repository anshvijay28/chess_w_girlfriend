"use client";

import { Clock, Dices, Trophy } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ChessGameSummary, CreateGameOptions } from "@/lib/api";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import CreateGameModal from "../components/CreateGameModal";
import { useChessGame, useChessGames } from "../hooks/useChessGame";
import { useStats } from "../hooks/useStats";

function formatTimeControlLabel(tc: string | null | undefined): string | null {
  if (!tc || tc === "none") return null;
  const [mins, inc] = tc.split("+");
  if (!mins) return tc;
  return inc && inc !== "0" ? `${mins} min + ${inc}s` : `${mins} min`;
}

function getWinnerLabel(game: ChessGameSummary): string | null {
  if (game.status !== "finished") return null;
  if (game.winner_id === game.white_player.id || game.result === "1-0") {
    return `${game.white_player.display_name} won`;
  }
  if (game.winner_id === game.black_player.id || game.result === "0-1") {
    return `${game.black_player.display_name} won`;
  }
  if (game.result === "1/2-1/2") {
    return "Draw";
  }
  return "Finished";
}

export default function ChessLobbyPage() {
  const router = useRouter();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const { data: games, isLoading } = useChessGames();
  const { stats } = useStats();
  const { createGame, isCreating } = useChessGame(null);

  async function handleCreateGame(options: CreateGameOptions) {
    const game = await createGame(options);
    setShowCreateModal(false);
    router.push(`/chess/${game.session_id}`);
  }

  return (
    <AuthGuard>
      <AppShell title="Chess">
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <section>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl text-rose-900">Chess</h1>
                <p className="text-sm text-rose-700">Active and completed games.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="btn-primary"
              >
                New game
              </button>
            </div>

            <div className="card-soft">
              <h2 className="mb-4 font-medium text-rose-900">Your games</h2>
              {isLoading && <p className="text-sm text-rose-600">Loading...</p>}
              {!isLoading && (!games || games.length === 0) && (
                <p className="text-sm text-rose-600">No games yet. Click New game to start one.</p>
              )}
              <ul className="space-y-3">
                {games?.map((game) => {
                  const tcLabel = formatTimeControlLabel(game.time_control);
                  const winnerLabel = getWinnerLabel(game);
                  return (
                    <li key={game.session_id}>
                      <Link
                        href={`/chess/${game.session_id}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-rose-100 px-4 py-3 transition hover:bg-rose-50"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate font-medium text-rose-900">
                              {game.title ||
                                `${game.white_player.display_name} vs ${game.black_player.display_name}`}
                            </p>
                            {winnerLabel && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                  winnerLabel === "Draw"
                                    ? "bg-rose-100 text-rose-800"
                                    : "bg-amber-100 text-amber-900"
                                }`}
                              >
                                {winnerLabel !== "Draw" && (
                                  <Trophy className="h-3 w-3 text-amber-600" />
                                )}
                                {winnerLabel}
                              </span>
                            )}
                            {tcLabel && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">
                                <Clock className="h-3 w-3" />
                                {tcLabel}
                              </span>
                            )}
                            {game.is_chess960 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-900">
                                <Dices className="h-3 w-3" />
                                Fischer Random
                              </span>
                            )}
                            {game.has_custom_setup && !game.is_chess960 && (
                              <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900">
                                Custom odds
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-rose-600">
                            {game.title
                              ? `${game.white_player.display_name} vs ${game.black_player.display_name} · `
                              : ""}
                            {game.status === "active"
                              ? `${game.move_count} moves · ${game.turn === "w" ? "White" : "Black"} to move`
                              : `${winnerLabel ?? "Finished"} · ${game.result ?? "done"}`}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm text-rose-500">Open →</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>

          <aside className="card-soft h-fit">
            <h2 className="font-display text-lg text-rose-900">Scoreboard</h2>
            {stats?.ansh && stats.anisha ? (
              <div className="mt-4 space-y-3 text-sm text-rose-800">
                <p>
                  <strong>{stats.ansh.player.display_name}:</strong> {stats.ansh.wins}W ·{" "}
                  {stats.ansh.losses}L
                </p>
                <p>
                  <strong>{stats.anisha.player.display_name}:</strong> {stats.anisha.wins}W ·{" "}
                  {stats.anisha.losses}L
                </p>
                <p className="text-rose-600">{stats.total_moves} total moves</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-rose-600">Stats appear after your first games.</p>
            )}
          </aside>
        </div>

        <CreateGameModal
          open={showCreateModal}
          isCreating={isCreating}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateGame}
        />
      </AppShell>
    </AuthGuard>
  );
}
