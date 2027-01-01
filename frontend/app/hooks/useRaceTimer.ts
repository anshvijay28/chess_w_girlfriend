"use client";

import { useCallback, useEffect, useRef } from "react";
import { formatRaceMs } from "@/lib/tango/format";

type UseRaceTimerParams = {
  isRunning: boolean;
  anchorMonoMs: number | null;
  fixedElapsedMs: number | null;
};

/**
 * High-precision millisecond race timer that writes directly to a DOM ref via
 * requestAnimationFrame, keeping React completely idle (0 re-renders/sec)
 * during active tapping.
 */
export function useRaceTimer({
  isRunning,
  anchorMonoMs,
  fixedElapsedMs,
}: UseRaceTimerParams) {
  const displayRef = useRef<HTMLSpanElement | null>(null);
  const anchorRef = useRef<number | null>(anchorMonoMs);

  useEffect(() => {
    anchorRef.current = anchorMonoMs;
  }, [anchorMonoMs]);

  useEffect(() => {
    const node = displayRef.current;
    if (!node) return;

    if (fixedElapsedMs != null) {
      node.textContent = formatRaceMs(fixedElapsedMs);
      return;
    }

    if (!isRunning || anchorMonoMs == null) {
      node.textContent = "0:00.000";
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      const update = () => {
        if (!displayRef.current) return;
        const elapsed = Math.max(0, performance.now() - anchorMonoMs);
        displayRef.current.textContent = formatRaceMs(elapsed);
      };
      update();
      const id = window.setInterval(update, 100);
      return () => window.clearInterval(id);
    }

    let rafId = 0;
    const tick = () => {
      if (displayRef.current) {
        const elapsed = Math.max(0, performance.now() - anchorMonoMs);
        displayRef.current.textContent = formatRaceMs(elapsed);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isRunning, anchorMonoMs, fixedElapsedMs]);

  const getElapsedMs = useCallback((): number | null => {
    if (fixedElapsedMs != null) return fixedElapsedMs;
    if (anchorRef.current == null) return null;
    return Math.max(0, Math.round(performance.now() - anchorRef.current));
  }, [fixedElapsedMs]);

  return {
    displayRef,
    getElapsedMs,
  };
}
