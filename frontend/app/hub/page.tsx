"use client";

import { ArrowRight, BookOpen, Crown, RotateCcw } from "lucide-react";
import Link from "next/link";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useChessGames } from "../hooks/useChessGame";
import { useStats } from "../hooks/useStats";

export default function HubPage() {
  const { stats, isLoading: statsLoading } = useStats();
  const { data: games } = useChessGames();

  const activeGamesCount =
    games?.filter((g) => g.status === "active").length ?? 0;

  return (
    <AuthGuard>
      <AppShell>
        <div className="space-y-8">
          <section className="grid gap-5 lg:grid-cols-12">
            <div className="surface-card flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
              <div>
                <p className="text-xs font-medium text-[var(--fg-subtle)]">
                  Head-to-Head Record
                </p>
                {statsLoading ? (
                  <div className="mt-4 space-y-3">
                    <div className="skeleton h-10 w-56" />
                    <div className="skeleton h-5 w-40" />
                  </div>
                ) : (
                  <>
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h1 className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[var(--fg)] sm:text-5xl">
                        {stats ? `${stats.ansh_wins} - ${stats.anisha_wins}` : "0 - 0"}
                      </h1>
                      <span className="text-sm font-medium text-[var(--fg-muted)]">
                        Ansh vs Anisha
                      </span>
                    </div>
                    <p className="mt-2.5 text-sm text-[var(--fg-muted)]">
                      {stats?.headline ?? "No completed games yet."}
                    </p>
                  </>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-3 pt-4 border-t border-[var(--border)]">
                <Link href="/chess" className="btn-primary">
                  <span>Open Chess</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
                {activeGamesCount > 0 && (
                  <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--accent-fg)]">
                    {activeGamesCount} active{" "}
                    {activeGamesCount === 1 ? "game" : "games"}
                  </span>
                )}
              </div>
            </div>

            <div className="surface-card flex flex-col justify-between p-6 lg:col-span-5">
              <h2 className="text-sm font-semibold text-[var(--fg)]">
                Match totals
              </h2>

              {statsLoading ? (
                <div className="mt-4 space-y-3">
                  <div className="skeleton h-9 w-full" />
                  <div className="skeleton h-9 w-full" />
                  <div className="skeleton h-9 w-full" />
                </div>
              ) : (
                <dl className="mt-4 divide-y divide-[var(--border)] text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Completed games</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.total_games ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Draws</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.draws ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Total moves</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.total_moves ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--fg-muted)]">
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Takebacks
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.total_takebacks ?? 0}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold tracking-tight text-[var(--fg)]">
              Activities
            </h2>

            <div className="grid gap-5 lg:grid-cols-12">
              <Link
                href="/chess"
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-7"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-fg)]">
                    <Crown className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] transition-transform group-hover:translate-x-0.5">
                    Play
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-semibold text-[var(--fg)]">
                    Chess
                  </h3>
                  <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-[var(--fg-muted)]">
                    Play untimed or timed matches with custom piece odds, Fischer
                    Random setups, pausable clocks, move replay, and takebacks.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {[
                    "Custom odds",
                    "Fischer Random",
                    "Pausable clocks",
                    "Move replay",
                  ].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </Link>

              <Link
                href="/reads"
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-fg)]">
                    <BookOpen className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] transition-transform group-hover:translate-x-0.5">
                    Read
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-semibold text-[var(--fg)]">
                    Daily Read
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[var(--fg-muted)]">
                    One curated essay per day with discussion prompts, shared
                    reading streak, and archive.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {["Daily pick", "Discussion prompts", "Archive"].map((tag) => (
                    <span
                      key={tag}
                      className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </Link>
            </div>
          </section>
        </div>
      </AppShell>
    </AuthGuard>
  );
}
