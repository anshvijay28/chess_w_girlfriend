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
      className={`flex w-full items-center justify-between rounded-xl border px-3 py-1.5 transition ${
        isWinner
          ? "border-amber-400 bg-amber-50/90 shadow-xs ring-2 ring-amber-200"
          : isActiveTurn
            ? "border-rose-300 bg-white shadow-xs"
            : "border-rose-100 bg-white/60"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={`flex h-7 w-7 items-center justify-center rounded-lg text-base ${
            color === "w"
              ? "border border-rose-200 bg-rose-50 text-rose-900"
              : "bg-rose-900 text-rose-50"
          }`}
        >
          {color === "w" ? "♔" : "♚"}
        </span>
        <span className="font-medium text-rose-950">{name}</span>
        {isWinner && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/90 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
            <Crown className="h-3.5 w-3.5 text-amber-700" />
            Winner
          </span>
        )}
        {!isWinner && isActiveTurn && (
          <span className="h-2 w-2 rounded-full bg-rose-500" title="To move" />
        )}
      </div>

      {isTimed && displayMs !== null && (
        <div
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-mono text-base font-semibold tabular-nums ${
            isPaused
              ? "bg-amber-100 text-amber-900"
              : isLow
                ? "bg-red-100 text-red-700"
                : isClockRunning
                  ? "bg-rose-500 text-white"
                  : "bg-rose-100/80 text-rose-800"
          }`}
        >
          {isPaused ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          )}
          {formatClock(displayMs)}
        </div>
      )}
    </div>
  );
}
