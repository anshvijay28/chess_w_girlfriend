"use client";

import { Clock, Crown, Pause } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Props = {
  name: string;
  color: "w" | "b";
  isActiveTurn: boolean;
  isWinner?: boolean;
  isTimed: boolean;
  isPaused?: boolean;
  timeMs: number | null | undefined;
  isClockRunning: boolean;
  dataUpdatedAt: number;
  onClockZero?: () => void;
};

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  if (clamped < 10_000) {
    const secs = Math.floor(clamped / 1000);
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:0${secs}.${tenths}`;
  }
  const totalSeconds = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function PlayerClockBar({
  name,
  color,
  isActiveTurn,
  isWinner = false,
  isTimed,
  isPaused = false,
  timeMs,
  isClockRunning,
  dataUpdatedAt,
  onClockZero,
}: Props) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const firedZeroRef = useRef(false);

  useEffect(() => {
    firedZeroRef.current = false;
  }, [dataUpdatedAt, timeMs, isClockRunning]);

  useEffect(() => {
    if (!isTimed || !isClockRunning) return;
    const id = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (
        timeMs != null &&
        dataUpdatedAt > 0 &&
        timeMs - (current - dataUpdatedAt) <= 0 &&
        !firedZeroRef.current
      ) {
        firedZeroRef.current = true;
        onClockZero?.();
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [isTimed, isClockRunning, timeMs, dataUpdatedAt, onClockZero]);

  const elapsed =
    isTimed && isClockRunning && dataUpdatedAt > 0
      ? Math.max(0, nowMs - dataUpdatedAt)
      : 0;
  const displayMs = timeMs != null ? Math.max(0, timeMs - elapsed) : null;
  const isLow = displayMs !== null && displayMs < 30_000 && isClockRunning;

  return (
    <div
      className="flex w-full items-center justify-between rounded-lg border px-3 py-1.5 transition-colors"
      style={
        isWinner
          ? {
              background: "var(--warn-bg)",
              borderColor: "var(--warn-border)",
            }
          : isActiveTurn
            ? {
                background: "var(--surface)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-sm)",
              }
            : {
                background: "var(--surface)",
                borderColor: "var(--border)",
                opacity: 0.85,
              }
      }
    >
      <div className="flex items-center gap-2.5">
        <span
          className="flex h-6 w-6 items-center justify-center rounded-md text-sm font-medium"
          style={
            color === "w"
              ? {
                  background: "#f2ece9",
                  color: "#141416",
                  border: "1px solid var(--border-strong)",
                }
              : {
                  background: "#232329",
                  color: "#f4f4f5",
                  border: "1px solid #383842",
                }
          }
          aria-label={color === "w" ? "White" : "Black"}
        >
          {color === "w" ? "♔" : "♚"}
        </span>
        <span className="text-sm font-semibold text-[var(--fg)]">{name}</span>
        {isWinner && (
          <span
            className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
            style={{
              background: "var(--warn-bg)",
              borderColor: "var(--warn-border)",
              color: "var(--warn-fg)",
            }}
          >
            <Crown className="h-3 w-3" strokeWidth={1.75} />
            Winner
          </span>
        )}
        {!isWinner && isActiveTurn && (
          <span className="rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-fg)]">
            Turn
          </span>
        )}
      </div>

      {isTimed && displayMs !== null && (
        <div
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-mono text-sm font-semibold tabular-nums"
          style={
            isPaused
              ? {
                  background: "var(--warn-bg)",
                  color: "var(--warn-fg)",
                }
              : isLow
                ? {
                    background: "var(--danger-bg)",
                    color: "var(--danger-fg)",
                  }
                : isClockRunning
                  ? {
                      background: "var(--accent)",
                      color: "#fcfcfb",
                    }
                  : {
                      background: "var(--surface-subtle)",
                      color: "var(--fg-muted)",
                    }
          }
        >
          {isPaused ? (
            <Pause className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
          {formatClock(displayMs)}
        </div>
      )}
    </div>
  );
}
