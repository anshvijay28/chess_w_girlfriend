"use client";

import { ArrowLeft, Check, Flag, HelpCircle } from "lucide-react";
import type { RefObject } from "react";
import { formatDifficultyLabel, formatRaceMs } from "@/lib/tango/format";
import type { TangoMatchDetail } from "@/lib/tango/types";

type Props = {
  match: TangoMatchDetail;
  timerRef: RefObject<HTMLSpanElement | null>;
  localFilledCount: number;
  showGoFlash: boolean;
  onBack: () => void;
  onOpenRules: () => void;
  onForfeit: () => void;
  canForfeit: boolean;
  isForfeiting: boolean;
};

export default function TangoRaceHud({
  match,
  timerRef,
  localFilledCount,
  showGoFlash,
  onBack,
  onOpenRules,
  onForfeit,
  canForfeit,
  isForfeiting,
}: Props) {
  const youCount = match.you.finished ? 36 : localFilledCount;
  const youPct = Math.round((youCount / 36) * 100);
  const opp = match.opponent;
  const oppCount = opp ? (opp.finished ? 36 : opp.filled_count) : 0;
  const oppPct = Math.round((oppCount / 36) * 100);

  return (
    <div className="w-full space-y-1.5">
      {/* Row 1: Back, live millisecond clock, quick icons */}
      <div className="flex h-10 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Tango"
            title="Back to Tango"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          </button>

          <div className="flex items-baseline gap-2">
            <span
              ref={timerRef}
              className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[var(--fg)]"
            >
              {match.you.elapsed_ms != null
                ? formatRaceMs(match.you.elapsed_ms)
                : "0:00.000"}
            </span>
            {showGoFlash && (
              <span
                className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold"
                style={{
                  background: "var(--success-bg)",
                  color: "var(--success-fg)",
                }}
              >
                Go
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="hidden rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)] sm:inline-block">
            {formatDifficultyLabel(match.difficulty)}
          </span>
          <button
            type="button"
            onClick={onOpenRules}
            aria-label="Tango rules"
            title="Tango rules"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
          >
            <HelpCircle className="h-4 w-4" strokeWidth={1.75} />
          </button>
          {canForfeit && (
            <button
              type="button"
              onClick={onForfeit}
              disabled={isForfeiting}
              aria-label="Give up and reveal solution"
              title="Give up"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--danger-fg)] disabled:opacity-45"
            >
              <Flag className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Give up</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Slim H2H progress strip (or solo counter) */}
      {match.mode === "versus" && opp ? (
        <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--surface)]">
          {/* You */}
          <div className="relative flex h-8 items-center justify-between gap-2 border-r border-[var(--border)] px-2.5 text-xs">
            <span className="truncate font-medium text-[var(--fg)]">
              {match.you.player.display_name}
            </span>
            {match.you.finished ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--success-fg)" }}
              >
                <Check className="h-3 w-3" strokeWidth={2} />
                {match.you.elapsed_ms != null
                  ? formatRaceMs(match.you.elapsed_ms)
                  : "Done"}
              </span>
            ) : match.you.forfeited ? (
              <span className="shrink-0 text-[11px] font-medium text-[var(--fg-subtle)]">
                Stopped
              </span>
            ) : (
              <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--fg-muted)]">
                {youCount}/36
              </span>
            )}
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[2px] bg-[var(--accent)] transition-[width] duration-150"
              style={{ width: `${youPct}%` }}
            />
          </div>

          {/* Opponent */}
          <div className="relative flex h-8 items-center justify-between gap-2 px-2.5 text-xs">
            <span className="truncate font-medium text-[var(--fg-muted)]">
              {opp.player.display_name}
            </span>
            {opp.finished ? (
              <span
                className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-semibold tabular-nums"
                style={{ color: "var(--warn-fg)" }}
              >
                <Check className="h-3 w-3" strokeWidth={2} />
                {opp.elapsed_ms != null ? formatRaceMs(opp.elapsed_ms) : "Done"}
              </span>
            ) : opp.forfeited ? (
              <span className="shrink-0 text-[11px] font-medium text-[var(--fg-subtle)]">
                Stopped
              </span>
            ) : (
              <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-[var(--fg-subtle)]">
                {oppCount}/36
              </span>
            )}
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-[2px] bg-[var(--border-strong)] transition-[width] duration-200"
              style={{ width: `${oppPct}%` }}
            />
          </div>
        </div>
      ) : (
        <div className="flex h-8 items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs">
          <span className="font-medium text-[var(--fg-muted)]">
            Solo practice ({formatDifficultyLabel(match.difficulty)})
          </span>
          <span className="font-mono font-semibold tabular-nums text-[var(--fg)]">
            {youCount}/36
          </span>
        </div>
      )}
    </div>
  );
}
