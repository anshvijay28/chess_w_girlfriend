"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useChessGame, useChessGames } from "../hooks/useChessGame";
import { useStats } from "../hooks/useStats";

export default function ChessLobbyPage() {
  const router = useRouter();
  const { data: games, isLoading } = useChessGames();
  const { stats } = useStats();
  const { createGame, isCreating } = useChessGame(null);

  async function startGame() {
    const game = await createGame();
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
                <p className="text-sm text-rose-700">Takebacks always welcome.</p>
              </div>
              <button
                type="button"
                onClick={() => void startGame()}
                disabled={isCreating}
                className="btn-primary"
              >
                {isCreating ? "Starting..." : "New game"}
              </button>
            </div>

            <div className="card-soft">
              <h2 className="mb-4 font-medium text-rose-900">Your games</h2>
              {isLoading && <p className="text-sm text-rose-600">Loading...</p>}
              {!isLoading && (!games || games.length === 0) && (
                <p className="text-sm text-rose-600">No games yet — start one together!</p>
              )}
              <ul className="space-y-3">
                {games?.map((game) => (
                  <li key={game.session_id}>
                    <Link
                      href={`/chess/${game.session_id}`}
                      className="flex items-center justify-between rounded-xl border border-rose-100 px-4 py-3 transition hover:bg-rose-50"
                    >
                      <div>
                        <p className="font-medium text-rose-900">
                          {game.white_player.display_name} vs {game.black_player.display_name}
                        </p>
                        <p className="text-xs text-rose-600">
                          {game.status === "active"
                            ? `${game.move_count} moves · ${game.turn === "w" ? "White" : "Black"} to move`
                            : `Finished · ${game.result ?? "done"}`}
                        </p>
                      </div>
                      <span className="text-sm text-rose-500">Open →</span>
                    </Link>
                  </li>
                ))}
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
                <p className="text-rose-600">{stats.total_moves} moves played together</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-rose-600">Stats appear after your first games.</p>
            )}
          </aside>
        </div>
      </AppShell>
    </AuthGuard>
  );
}
