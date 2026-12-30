"use client";

import { ArrowRight, Clock, Dices, Plus, Trophy } from "lucide-react";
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
  return inc && inc !== "0" ? `${mins}+${inc}` : `${mins}m`;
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
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
                  Chess
                </h1>
                <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
                  Active and completed matches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="btn-primary"
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                New game
              </button>
            </div>

            <div className="surface-card overflow-hidden">
              <div className="border-b border-[var(--border)] px-5 py-3.5">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  Matches
                </h2>
              </div>

              {isLoading && (
                <div className="space-y-3 p-5">
                  <div className="skeleton h-14 w-full" />
                  <div className="skeleton h-14 w-full" />
                  <div className="skeleton h-14 w-full" />
                </div>
              )}

              {!isLoading && (!games || games.length === 0) && (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-[var(--fg)]">
                    No games yet
                  </p>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    Start a match with standard rules, custom piece odds, or
                    Fischer Random.
                  </p>
                </div>
              )}

              {games && games.length > 0 && (
                <ul className="divide-y divide-[var(--border)]">
                  {games.map((game) => {
                    const tcLabel = formatTimeControlLabel(game.time_control);
                    const winnerLabel = getWinnerLabel(game);
                    const matchup = `${game.white_player.display_name} vs ${game.black_player.display_name}`;
                    return (
                      <li key={game.session_id}>
                        <Link
                          href={`/chess/${game.session_id}`}
                          className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[var(--fg)]">
                                {game.title || matchup}
                              </p>
                              {winnerLabel && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
                                  style={
                                    winnerLabel === "Draw"
                                      ? {
                                          background: "var(--surface-subtle)",
                                          color: "var(--fg-muted)",
                                        }
                                      : {
                                          background: "var(--warn-bg)",
                                          color: "var(--warn-fg)",
                                        }
                                  }
                                >
                                  {winnerLabel !== "Draw" && (
                                    <Trophy className="h-3 w-3" strokeWidth={1.75} />
                                  )}
                                  {winnerLabel}
                                </span>
                              )}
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

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--fg-muted)]">
                              {game.title && <span>{matchup}</span>}
                              <span className="font-mono">
                                {game.status === "active"
                                  ? `${game.move_count} moves, ${game.turn === "w" ? "White" : "Black"} to move`
                                  : `Result ${game.result ?? "done"}`}
                              </span>
                            </div>
                          </div>

                          <ArrowRight
                            className="h-4 w-4 shrink-0 text-[var(--fg-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--fg)]"
                            strokeWidth={1.75}
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          <aside className="surface-card p-5">
            <h2 className="text-sm font-semibold text-[var(--fg)]">
              Scoreboard
            </h2>

            {stats?.ansh && stats.anisha ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {[stats.ansh, stats.anisha].map((entry) => (
                    <div
                      key={entry.player.id}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3"
                    >
                      <p className="text-xs font-medium text-[var(--fg-muted)]">
                        {entry.player.display_name}
                      </p>
                      <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[var(--fg)]">
                        {entry.wins}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--fg-subtle)]">
                        {entry.wins}W / {entry.losses}L
                      </p>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-xs text-[var(--fg-muted)]">
                  <span>Total moves</span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                    {stats.total_moves}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--fg-muted)]">
                Stats will appear after the first completed game.
              </p>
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
