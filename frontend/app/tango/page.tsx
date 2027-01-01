"use client";

import {
  ArrowRight,
  Clock,
  Plus,
  Swords,
  Trophy,
  User,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  formatDifficultyLabel,
  formatMarginMs,
  formatRaceMs,
} from "@/lib/tango/format";
import type {
  CreateTangoMatchOptions,
  TangoMatchSummary,
  TangoMode,
} from "@/lib/tango/types";
import AppShell from "../components/AppShell";
import AuthGuard from "../components/AuthGuard";
import {
  useCreateTangoMatch,
  useTangoMatches,
  useTangoStats,
} from "../hooks/useTangoMatches";
import CreateTangoModal from "./components/CreateTangoModal";

function getMatchWinnerLabel(match: TangoMatchSummary): string | null {
  if (match.status !== "finished") return null;
  if (match.mode === "solo") return "Completed";
  if (match.result === "draw") return "Tie";
  if (match.winner_slug === match.p1_slug) return `${match.p1_name} won`;
  if (match.winner_slug && match.winner_slug === match.p2_slug && match.p2_name) {
    return `${match.p2_name} won`;
  }
  return "Finished";
}

function getWinningTimeMs(match: TangoMatchSummary): number | null {
  if (match.mode === "solo") return match.p1_elapsed_ms;
  if (match.winner_slug === match.p1_slug) return match.p1_elapsed_ms;
  if (match.winner_slug === match.p2_slug) return match.p2_elapsed_ms;
  if (match.p1_elapsed_ms != null && match.p2_elapsed_ms != null) {
    return Math.min(match.p1_elapsed_ms, match.p2_elapsed_ms);
  }
  return match.p1_elapsed_ms ?? match.p2_elapsed_ms ?? null;
}

function getLiveStatusLabel(status: TangoMatchSummary["status"]): string {
  if (status === "waiting") return "Waiting in lobby";
  if (status === "countdown") return "Starting";
  if (status === "settling") return "Confirming";
  if (status === "active") return "Live race";
  if (status === "abandoned") return "Ended";
  return "Finished";
}

export default function TangoLobbyPage() {
  const router = useRouter();
  const [modalMode, setModalMode] = useState<TangoMode | null>(null);
  const { data: matches, isLoading } = useTangoMatches();
  const { stats } = useTangoStats();
  const { createMatch, isCreating } = useCreateTangoMatch();

  const activeMatch = matches?.find(
    (m) =>
      m.status === "waiting" ||
      m.status === "countdown" ||
      m.status === "active" ||
      m.status === "settling"
  );

  const anshEntry = stats?.players.find((p) => p.player.slug === "ansh");
  const anishaEntry = stats?.players.find((p) => p.player.slug === "anisha");
  const fastestOwner =
    stats?.fastest_player_slug === "ansh"
      ? "Ansh"
      : stats?.fastest_player_slug === "anisha"
        ? "Anisha"
        : null;

  async function handleCreateMatch(options: CreateTangoMatchOptions) {
    const created = await createMatch(options);
    setModalMode(null);
    router.push(`/tango/${created.session_id}`);
  }

  return (
    <AuthGuard>
      <AppShell title="Tango">
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_300px]">
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
                  Tango
                </h1>
                <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
                  Head-to-head 6x6 Sun and Moon races.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalMode("solo")}
                  className="btn-secondary"
                >
                  <User className="h-4 w-4" strokeWidth={1.75} />
                  Solo practice
                </button>
                <button
                  type="button"
                  onClick={() => setModalMode("versus")}
                  className="btn-primary"
                >
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  New match
                </button>
              </div>
            </div>

            {/* Pinned live/waiting match banner for 1-tap join on mobile */}
            {activeMatch && (
              <Link
                href={`/tango/${activeMatch.session_id}`}
                className="surface-card group flex flex-wrap items-center justify-between gap-3 p-4 transition-colors"
                style={{
                  borderColor: "var(--accent-border)",
                  background: "var(--accent-soft)",
                }}
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[#fcfcfb]">
                    <Swords className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p
                      className="text-sm font-semibold"
                      style={{ color: "var(--accent-fg)" }}
                    >
                      {activeMatch.title ||
                        (activeMatch.mode === "solo"
                          ? "Active solo board"
                          : "Active Tango Versus match")}
                    </p>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {getLiveStatusLabel(activeMatch.status)} |{" "}
                      {formatDifficultyLabel(activeMatch.difficulty)}
                    </p>
                  </div>
                </div>

                <span className="btn-primary px-3 py-1.5 text-xs">
                  {activeMatch.status === "waiting"
                    ? "Join lobby"
                    : "Resume race"}
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              </Link>
            )}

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

              {!isLoading && (!matches || matches.length === 0) && (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm font-medium text-[var(--fg)]">
                    No Tango matches yet
                  </p>
                  <p className="mt-1 text-xs text-[var(--fg-muted)]">
                    Start a Versus race or warm up with a solo 6x6 board.
                  </p>
                </div>
              )}

              {matches && matches.length > 0 && (
                <ul className="divide-y divide-[var(--border)]">
                  {matches.map((match) => {
                    const winnerLabel = getMatchWinnerLabel(match);
                    const winTime = getWinningTimeMs(match);
                    const marginLabel = formatMarginMs(match.margin_ms);
                    const isLive =
                      match.status === "waiting" ||
                      match.status === "countdown" ||
                      match.status === "active" ||
                      match.status === "settling";

                    const matchup =
                      match.mode === "solo"
                        ? `${match.p1_name} (Solo)`
                        : `${match.p1_name} vs ${match.p2_name ?? "Opponent"}`;

                    return (
                      <li key={match.session_id}>
                        <Link
                          href={`/tango/${match.session_id}`}
                          className="group flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-[var(--surface-subtle)]"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[var(--fg)]">
                                {match.title || matchup}
                              </p>

                              {isLive && (
                                <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-fg)]">
                                  {getLiveStatusLabel(match.status)}
                                </span>
                              )}

                              {winnerLabel && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium"
                                  style={
                                    winnerLabel === "Tie" ||
                                    match.mode === "solo"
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
                                  {winnerLabel !== "Tie" &&
                                    match.mode === "versus" && (
                                      <Trophy
                                        className="h-3 w-3"
                                        strokeWidth={1.75}
                                      />
                                    )}
                                  {winnerLabel}
                                </span>
                              )}

                              <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                                {formatDifficultyLabel(match.difficulty)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[var(--fg-muted)]">
                              {match.title && <span>{matchup}</span>}
                              {winTime != null && (
                                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                                  <Clock
                                    className="h-3 w-3"
                                    strokeWidth={1.75}
                                  />
                                  {formatRaceMs(winTime)}
                                  {marginLabel && match.mode === "versus" && (
                                    <span className="text-[var(--fg-subtle)]">
                                      ({marginLabel})
                                    </span>
                                  )}
                                </span>
                              )}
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
              Tango Scoreboard
            </h2>

            {anshEntry && anishaEntry ? (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  {[anshEntry, anishaEntry].map((entry) => (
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
                      <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--fg-subtle)]">
                        {entry.wins}W / {entry.losses}L
                      </p>
                      {entry.best_time_ms != null && (
                        <p className="mt-1.5 font-mono text-[11px] tabular-nums text-[var(--fg-muted)]">
                          Best {formatRaceMs(entry.best_time_ms)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                <dl className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <dt className="inline-flex items-center gap-1.5 text-[var(--fg-muted)]">
                      <Zap className="h-3.5 w-3.5" strokeWidth={1.75} />
                      Fastest solve
                    </dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.fastest_time_ms != null
                        ? `${formatRaceMs(stats.fastest_time_ms)}${
                            fastestOwner ? ` (${fastestOwner})` : ""
                          }`
                        : "None yet"}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[var(--fg-muted)]">Completed races</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.total_matches ?? 0}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-[var(--fg-muted)]">Exact ties</dt>
                    <dd className="font-mono font-semibold tabular-nums text-[var(--fg)]">
                      {stats?.draws ?? 0}
                    </dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[var(--fg-muted)]">
                Head-to-head Tango stats will appear after your first race.
              </p>
            )}
          </aside>
        </div>

        {modalMode && (
          <CreateTangoModal
            key={modalMode}
            open
            defaultMode={modalMode}
            isCreating={isCreating}
            onClose={() => setModalMode(null)}
            onCreate={handleCreateMatch}
          />
        )}
      </AppShell>
    </AuthGuard>
  );
}
