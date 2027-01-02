"use client";

import {
  ArrowRight,
  BookOpen,
  Crown,
  Gift,
  RotateCcw,
  SunMoon,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatRaceMs } from "@/lib/tango/format";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import { useChessGames } from "../hooks/useChessGame";
import { useStats } from "../hooks/useStats";
import { useTangoStats } from "../hooks/useTangoMatches";

type TotalsTab = "chess" | "tango";

export default function HubPage() {
  const { stats: chessStats, isLoading: chessStatsLoading } = useStats();
  const { stats: tangoStats, isLoading: tangoStatsLoading } = useTangoStats();
  const { data: chessGames } = useChessGames();
  const [totalsTab, setTotalsTab] = useState<TotalsTab>("chess");

  const activeChessCount =
    chessGames?.filter((g) => g.status === "active").length ?? 0;

  const tangoAnshWins =
    tangoStats?.players.find((p) => p.player.slug === "ansh")?.wins ?? 0;
  const tangoAnishaWins =
    tangoStats?.players.find((p) => p.player.slug === "anisha")?.wins ?? 0;

  const combinedAnshWins = (chessStats?.ansh_wins ?? 0) + tangoAnshWins;
  const combinedAnishaWins = (chessStats?.anisha_wins ?? 0) + tangoAnishaWins;
  const combinedCompleted =
    (chessStats?.total_games ?? 0) + (tangoStats?.total_matches ?? 0);

  const combinedHeadline =
    combinedCompleted === 0
      ? "No completed games yet."
      : combinedAnshWins === combinedAnishaWins
        ? `Tied across ${combinedCompleted} completed matches.`
        : combinedAnshWins > combinedAnishaWins
          ? `Ansh leads by ${combinedAnshWins - combinedAnishaWins} across Chess and Tango.`
          : `Anisha leads by ${combinedAnishaWins - combinedAnshWins} across Chess and Tango.`;

  const tangoActiveLabel =
    tangoStats?.active_match_status === "waiting"
      ? "Waiting in lobby"
      : tangoStats?.active_match_status === "countdown" ||
          tangoStats?.active_match_status === "active" ||
          tangoStats?.active_match_status === "settling"
        ? "Live race"
        : null;

  const fastestOwner =
    tangoStats?.fastest_player_slug === "ansh"
      ? "Ansh"
      : tangoStats?.fastest_player_slug === "anisha"
        ? "Anisha"
        : null;

  const isHeaderLoading = chessStatsLoading && tangoStatsLoading;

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
                {isHeaderLoading ? (
                  <div className="mt-4 space-y-3">
                    <div className="skeleton h-10 w-56" />
                    <div className="skeleton h-5 w-40" />
                  </div>
                ) : (
                  <>
                    <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                      <h1 className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[var(--fg)] sm:text-5xl">
                        {`${combinedAnshWins} - ${combinedAnishaWins}`}
                      </h1>
                      <span className="text-sm font-medium text-[var(--fg-muted)]">
                        Ansh vs Anisha
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[var(--fg-muted)]">
                      {combinedHeadline}
                    </p>

                    <div className="mt-4 grid max-w-sm grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
                        <p className="text-[11px] font-medium text-[var(--fg-subtle)]">
                          Chess
                        </p>
                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--fg)]">
                          {`${chessStats?.ansh_wins ?? 0} - ${chessStats?.anisha_wins ?? 0}`}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2">
                        <p className="text-[11px] font-medium text-[var(--fg-subtle)]">
                          Tango
                        </p>
                        <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--fg)]">
                          {`${tangoAnshWins} - ${tangoAnishaWins}`}
                        </p>
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[var(--border)] pt-4">
                <Link href="/chess" className="btn-primary">
                  <span>Open Chess</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
                <Link href="/tango" className="btn-secondary">
                  <span>Open Tango</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
                {activeChessCount > 0 && (
                  <span className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 font-mono text-xs font-medium text-[var(--accent-fg)]">
                    {activeChessCount} active chess
                  </span>
                )}
                {tangoActiveLabel && tangoStats?.active_match_id && (
                  <Link
                    href={`/tango/${tangoStats.active_match_id}`}
                    className="rounded-md bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-fg)] hover:underline"
                  >
                    Tango: {tangoActiveLabel}
                  </Link>
                )}
              </div>
            </div>

            <div className="surface-card flex flex-col justify-between p-6 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--fg)]">
                  Match totals
                </h2>

                <div
                  role="tablist"
                  aria-label="Match total game"
                  className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-xs"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={totalsTab === "chess"}
                    onClick={() => setTotalsTab("chess")}
                    className="rounded-md px-2.5 py-1 font-medium transition-colors"
                    style={
                      totalsTab === "chess"
                        ? {
                            background: "var(--surface)",
                            color: "var(--fg)",
                            boxShadow: "var(--shadow-sm)",
                          }
                        : { color: "var(--fg-muted)" }
                    }
                  >
                    Chess
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={totalsTab === "tango"}
                    onClick={() => setTotalsTab("tango")}
                    className="rounded-md px-2.5 py-1 font-medium transition-colors"
                    style={
                      totalsTab === "tango"
                        ? {
                            background: "var(--surface)",
                            color: "var(--fg)",
                            boxShadow: "var(--shadow-sm)",
                          }
                        : { color: "var(--fg-muted)" }
                    }
                  >
                    Tango
                  </button>
                </div>
              </div>

              {totalsTab === "chess" ? (
                chessStatsLoading ? (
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
                        {chessStats?.total_games ?? 0}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--fg-muted)]">Draws</dt>
                      <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                        {chessStats?.draws ?? 0}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="text-[var(--fg-muted)]">Total moves</dt>
                      <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                        {chessStats?.total_moves ?? 0}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <dt className="inline-flex items-center gap-1.5 text-[var(--fg-muted)]">
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                        Takebacks
                      </dt>
                      <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                        {chessStats?.total_takebacks ?? 0}
                      </dd>
                    </div>
                  </dl>
                )
              ) : tangoStatsLoading ? (
                <div className="mt-4 space-y-3">
                  <div className="skeleton h-9 w-full" />
                  <div className="skeleton h-9 w-full" />
                  <div className="skeleton h-9 w-full" />
                </div>
              ) : (
                <dl className="mt-4 divide-y divide-[var(--border)] text-sm">
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Completed races</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {tangoStats?.total_matches ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Exact ties</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {tangoStats?.draws ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--fg-muted)]">
                      <Zap className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Fastest solve
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {tangoStats?.fastest_time_ms != null
                        ? `${formatRaceMs(tangoStats.fastest_time_ms)}${
                            fastestOwner ? ` (${fastestOwner})` : ""
                          }`
                        : "None yet"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <dt className="text-[var(--fg-muted)]">Best streak</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {Math.max(
                        0,
                        ...(tangoStats?.players.map((p) => p.best_streak) ?? [0])
                      )}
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
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-6"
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
                href="/tango"
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-fg)]">
                      <SunMoon className="h-5 w-5" strokeWidth={1.75} />
                    </div>
                    {tangoActiveLabel && (
                      <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-fg)]">
                        {tangoActiveLabel}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] transition-transform group-hover:translate-x-0.5">
                    Play
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-semibold text-[var(--fg)]">
                    Tango
                  </h3>
                  <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-[var(--fg-muted)]">
                    Race head-to-head on identical 6x6 Sun and Moon logic grids
                    with a live millisecond timer and solo practice.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {[
                    "6x6 logic",
                    "Live race",
                    "Millisecond timer",
                    "Solo practice",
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
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-6"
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
                  <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-[var(--fg-muted)]">
                    One curated essay per day with discussion prompts, shared
                    reading streak, and archive.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {["Daily pick", "Discussion prompts", "Archive"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </Link>

              <Link
                href="/wishlist"
                className="surface-card group flex flex-col justify-between p-6 transition-colors hover:border-[var(--border-strong)] lg:col-span-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-fg)]">
                    <Gift className="h-5 w-5" strokeWidth={1.75} />
                  </div>
                  <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)] transition-transform group-hover:translate-x-0.5">
                    Open
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-semibold text-[var(--fg)]">
                    Wishlist
                  </h3>
                  <p className="mt-1.5 max-w-[54ch] text-sm leading-relaxed text-[var(--fg-muted)]">
                    Keep your own gift list updated and view each other&apos;s
                    lists with private purchased tracking.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap gap-2">
                  {["My list", "Partner list", "Links and notes", "No spoilers"].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)]"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
              </Link>
            </div>
          </section>
        </div>
      </AppShell>
    </AuthGuard>
  );
}
