"use client";

import { ArrowRight, Eye, Handshake, RotateCcw, Trophy } from "lucide-react";
import Link from "next/link";
import { formatMarginMs, formatRaceMs } from "@/lib/tango/format";
import type { TangoMatchDetail } from "@/lib/tango/types";

type Props = {
  match: TangoMatchDetail;
  viewingSolution: boolean;
  onToggleSolution: (show: boolean) => void;
  onRematch: () => void;
  isCreatingRematch: boolean;
  onRevealSolution?: () => void;
  isForfeiting?: boolean;
};

export default function TangoResultBanner({
  match,
  viewingSolution,
  onToggleSolution,
  onRematch,
  isCreatingRematch,
  onRevealSolution,
  isForfeiting = false,
}: Props) {
  const isSettling = match.status === "settling";
  const isFinished =
    match.status === "finished" || match.status === "abandoned";
  const youStillPlaying =
    !match.you.finished && !match.you.forfeited && match.status === "finished";

  if (!isSettling && !isFinished) return null;

  const opp = match.opponent;
  const youWon = match.winner_id === match.you.player.id;
  const oppWon = opp != null && match.winner_id === opp.player.id;
  const isDraw = match.result === "draw";
  const isSolo = match.mode === "solo";

  const marginLabel = formatMarginMs(match.margin_ms);

  // Compact settling banner (2.5s confirmation window)
  if (isSettling) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full rounded-xl border px-3.5 py-2.5"
        style={{
          background: "var(--surface)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-[var(--fg)]">
              {match.you.finished
                ? "Finish submitted"
                : `${opp?.player.display_name ?? "Opponent"} finished`}
            </p>
            <p className="text-xs text-[var(--fg-muted)]">
              Confirming official millisecond times...
            </p>
          </div>
          {match.you.elapsed_ms != null && (
            <span className="rounded-md bg-[var(--surface-subtle)] px-2.5 py-1 font-mono text-sm font-semibold tabular-nums text-[var(--fg)]">
              {formatRaceMs(match.you.elapsed_ms)}
            </span>
          )}
        </div>
      </div>
    );
  }

  // Banner when opponent won and you chose to keep finishing your board
  if (youStillPlaying && oppWon && opp) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full rounded-xl border px-3.5 py-2.5"
        style={{
          background: "var(--warn-bg)",
          borderColor: "var(--warn-border)",
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p
              className="text-sm font-semibold"
              style={{ color: "var(--warn-fg)" }}
            >
              {opp.player.display_name} won in{" "}
              <span className="font-mono tabular-nums">
                {formatRaceMs(opp.elapsed_ms)}
              </span>
            </p>
            <p className="text-xs text-[var(--fg-muted)]">
              Keep solving to log your time, or stop and view the solution.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onRevealSolution && (
              <button
                type="button"
                onClick={onRevealSolution}
                disabled={isForfeiting}
                className="btn-secondary px-2.5 py-1 text-xs"
              >
                <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                Reveal solution
              </button>
            )}
            {match.rematch_session_id ? (
              <Link
                href={`/tango/${match.rematch_session_id}`}
                className="btn-primary px-2.5 py-1 text-xs"
              >
                Join rematch
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  // Full finished summary card
  let headline = "Match finished";
  if (isSolo) {
    headline = match.you.forfeited ? "Solution revealed" : "Puzzle solved";
  } else if (isDraw) {
    headline = "Exact tie";
  } else if (youWon) {
    headline = "You won";
  } else if (oppWon && opp) {
    headline = `${opp.player.display_name} won`;
  } else if (match.status === "abandoned") {
    headline = "Match ended";
  }

  const cardStyle = youWon || (isSolo && !match.you.forfeited)
    ? {
        background: "var(--success-bg)",
        borderColor: "var(--success-border)",
      }
    : oppWon
      ? {
          background: "var(--warn-bg)",
          borderColor: "var(--warn-border)",
        }
      : {
          background: "var(--surface)",
          borderColor: "var(--border-strong)",
        };

  const titleColor = youWon || (isSolo && !match.you.forfeited)
    ? "var(--success-fg)"
    : oppWon
      ? "var(--warn-fg)"
      : "var(--fg)";

  const canToggleSolution = Boolean(match.solution && match.you.forfeited);

  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full space-y-3 rounded-xl border p-4"
      style={cardStyle}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {isDraw ? (
            <Handshake
              className="h-5 w-5 text-[var(--fg-muted)]"
              strokeWidth={1.75}
            />
          ) : (
            <Trophy
              className="h-5 w-5"
              style={{ color: titleColor }}
              strokeWidth={1.75}
            />
          )}
          <h2 className="text-base font-semibold" style={{ color: titleColor }}>
            {headline}
          </h2>
          {marginLabel && !isDraw && !isSolo && (
            <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--fg)]">
              {marginLabel}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {match.rematch_session_id ? (
            <Link
              href={`/tango/${match.rematch_session_id}`}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              Join rematch
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
          ) : (
            <button
              type="button"
              onClick={onRematch}
              disabled={isCreatingRematch}
              className="btn-primary px-3 py-1.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              {isCreatingRematch ? "Starting..." : "Rematch"}
            </button>
          )}
          <Link href="/tango" className="btn-secondary px-3 py-1.5 text-xs">
            Lobby
          </Link>
        </div>
      </div>

      {/* Exact millisecond finish times */}
      <div
        className={`grid gap-2 ${isSolo ? "grid-cols-1" : "grid-cols-2"}`}
      >
        {[match.you, ...(isSolo || !opp ? [] : [opp])].map((entry) => {
          const isWinnerRow = match.winner_id === entry.player.id;
          return (
            <div
              key={entry.player.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2"
            >
              <span className="truncate text-xs font-medium text-[var(--fg-muted)]">
                {entry.player.display_name}
              </span>
              <span
                className="font-mono text-sm font-semibold tabular-nums"
                style={{
                  color: isWinnerRow ? "var(--fg)" : "var(--fg-muted)",
                }}
              >
                {entry.elapsed_ms != null
                  ? formatRaceMs(entry.elapsed_ms)
                  : entry.forfeited
                    ? "Did not finish"
                    : "Still solving"}
              </span>
            </div>
          );
        })}
      </div>

      {canToggleSolution && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[var(--fg-muted)]">
            Board view
          </span>
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onToggleSolution(false)}
              className="rounded-md px-2.5 py-1 font-medium transition-colors"
              style={
                !viewingSolution
                  ? {
                      background: "var(--accent)",
                      color: "#fcfcfb",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              Your board
            </button>
            <button
              type="button"
              onClick={() => onToggleSolution(true)}
              className="rounded-md px-2.5 py-1 font-medium transition-colors"
              style={
                viewingSolution
                  ? {
                      background: "var(--accent)",
                      color: "#fcfcfb",
                    }
                  : { color: "var(--fg-muted)" }
              }
            >
              Solution
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
