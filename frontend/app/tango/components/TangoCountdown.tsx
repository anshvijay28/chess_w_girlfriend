"use client";

import { useEffect, useState } from "react";

type Props = {
  startsAtMs: number | null;
  estServerNowMs: () => number;
};

/**
 * Synchronized 3-2-1 countdown displayed inside the exact aspect-square board
 * footprint (zero layout shift when the live board appears at T=0).
 */
export default function TangoCountdown({ startsAtMs, estServerNowMs }: Props) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    startsAtMs != null ? Math.max(0, startsAtMs - estServerNowMs()) : 3000
  );

  useEffect(() => {
    if (startsAtMs == null) return;
    let rafId = 0;
    const tick = () => {
      const rem = Math.max(0, startsAtMs - estServerNowMs());
      setRemainingMs(rem);
      if (rem > 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [startsAtMs, estServerNowMs]);

  const inSyncBuffer = remainingMs > 3000;
  const secondsLeft = Math.ceil(remainingMs / 1000);
  const subSecondProgress = inSyncBuffer
    ? 0
    : remainingMs === 0
      ? 1
      : 1 - (remainingMs % 1000) / 1000;

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - subSecondProgress);

  return (
    <div
      role="status"
      aria-live="assertive"
      className="relative flex aspect-square w-full flex-col items-center justify-center rounded-xl border-[1.5px] border-[var(--border-strong)] bg-[var(--surface)]"
      style={{ boxShadow: "var(--shadow-sm)" }}
    >
      <div className="relative flex h-36 w-36 items-center justify-center">
        <svg
          viewBox="0 0 124 124"
          className="h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="62"
            cy="62"
            r={radius}
            fill="none"
            stroke="var(--border)"
            strokeWidth="3"
          />
          {!inSyncBuffer && remainingMs > 0 && (
            <circle
              cx="62"
              cy="62"
              r={radius}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          )}
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          {inSyncBuffer ? (
            <span className="text-sm font-medium text-[var(--fg-muted)]">
              Starting
            </span>
          ) : remainingMs > 0 ? (
            <span className="font-mono text-6xl font-semibold tabular-nums text-[var(--fg)]">
              {secondsLeft}
            </span>
          ) : (
            <span className="font-mono text-2xl font-semibold text-[var(--accent)]">
              Go
            </span>
          )}
        </div>
      </div>

      <p className="mt-4 text-xs font-medium text-[var(--fg-muted)]">
        {remainingMs > 0
          ? "Board reveals simultaneously at zero."
          : "Opening board..."}
      </p>
    </div>
  );
}
