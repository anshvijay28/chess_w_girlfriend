import type { TangoDifficulty } from "./types";

/**
 * Formats milliseconds as M:SS.mmm (e.g. 0:38.412 or 12:04.009).
 * Always zero-pads seconds and milliseconds for stable tabular-nums display.
 */
export function formatRaceMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "0:00.000";
  const clamped = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const millis = clamped % 1000;
  return `${mins}:${secs.toString().padStart(2, "0")}.${millis
    .toString()
    .padStart(3, "0")}`;
}

/**
 * Formats a winning margin in milliseconds as +0.412s or +1m 04.210s.
 */
export function formatMarginMs(diffMs: number | null | undefined): string | null {
  if (diffMs == null || !Number.isFinite(diffMs)) return null;
  const abs = Math.max(0, Math.round(Math.abs(diffMs)));
  if (abs === 0) return "0.000s";
  if (abs < 60_000) {
    const secs = Math.floor(abs / 1000);
    const millis = abs % 1000;
    return `+${secs}.${millis.toString().padStart(3, "0")}s`;
  }
  const mins = Math.floor(abs / 60_000);
  const rem = abs % 60_000;
  const secs = Math.floor(rem / 1000);
  const millis = rem % 1000;
  return `+${mins}m ${secs.toString().padStart(2, "0")}.${millis
    .toString()
    .padStart(3, "0")}s`;
}

export function formatDifficultyLabel(difficulty: TangoDifficulty): string {
  if (difficulty === "easy") return "Easy";
  if (difficulty === "hard") return "Hard";
  return "Medium";
}
