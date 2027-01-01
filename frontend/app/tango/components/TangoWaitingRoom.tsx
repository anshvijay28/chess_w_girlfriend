"use client";

import { ArrowLeft, Check, Copy, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { formatDifficultyLabel } from "@/lib/tango/format";
import type { TangoMatchDetail } from "@/lib/tango/types";

type Props = {
  match: TangoMatchDetail;
  isUpdatingReady: boolean;
  onSetReady: (ready: boolean) => Promise<void>;
};

export default function TangoWaitingRoom({
  match,
  isUpdatingReady,
  onSetReady,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const opp = match.opponent;

  async function handleCopyLink() {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleToggleReady() {
    setError(null);
    try {
      await onSetReady(!match.you.ready);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update ready status."
      );
    }
  }

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Link
          href="/tango"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--fg-muted)] transition-colors hover:text-[var(--fg)]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
          Tango
        </Link>

        <div className="flex items-center gap-2">
          <span className="rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-xs font-medium text-[var(--fg-muted)]">
            {formatDifficultyLabel(match.difficulty)}
          </span>
          <button
            type="button"
            onClick={handleCopyLink}
            className="btn-secondary px-2.5 py-1 text-xs"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                Copy link
              </>
            )}
          </button>
        </div>
      </div>

      <div className="surface-card space-y-5 p-5 sm:p-6">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--fg)]">
            {match.title || "Tango Versus"}
          </h1>
          <p className="mt-0.5 text-sm text-[var(--fg-muted)]">
            Both players receive the same 6x6 board when the countdown finishes.
          </p>
        </div>

        {/* Masked 6x6 board preview */}
        <div className="relative mx-auto flex aspect-square max-w-[240px] items-center justify-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-subtle)]">
          <div
            aria-hidden="true"
            className="grid h-full w-full grid-cols-6 grid-rows-6 opacity-40"
          >
            {Array.from({ length: 36 }).map((_, i) => (
              <div
                key={i}
                className="border-[0.5px] border-[var(--border-strong)]"
              />
            ))}
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--surface)]/75 px-4 text-center backdrop-blur-[1px]">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)]">
              <Lock className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <p className="text-xs font-medium text-[var(--fg-muted)]">
              Board stays hidden until both players are ready.
            </p>
          </div>
        </div>

        {/* 2-player readiness row */}
        <div className="grid grid-cols-2 gap-3">
          {[match.you, opp].map((entry, idx) => {
            if (!entry) return null;
            const isReady = entry.ready;
            return (
              <div
                key={entry.player.id || idx}
                className="rounded-lg border p-3 transition-colors"
                style={
                  isReady
                    ? {
                        background: "var(--success-bg)",
                        borderColor: "var(--success-border)",
                      }
                    : {
                        background: "var(--surface-subtle)",
                        borderColor: "var(--border)",
                      }
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-[var(--fg)]">
                    {entry.player.display_name}
                  </p>
                  {idx === 0 && (
                    <span className="text-[11px] text-[var(--fg-subtle)]">
                      You
                    </span>
                  )}
                </div>
                <p
                  className="mt-1 inline-flex items-center gap-1 text-xs font-medium"
                  style={{
                    color: isReady ? "var(--success-fg)" : "var(--fg-muted)",
                  }}
                >
                  {isReady && <Check className="h-3.5 w-3.5" strokeWidth={2} />}
                  {isReady ? "Ready" : "Not ready"}
                </p>
              </div>
            );
          })}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border px-3 py-2 text-xs font-medium"
            style={{
              background: "var(--danger-bg)",
              borderColor: "var(--danger-border)",
              color: "var(--danger-fg)",
            }}
          >
            {error}
          </p>
        )}

        <div className="space-y-2">
          <button
            type="button"
            onClick={handleToggleReady}
            disabled={isUpdatingReady}
            className={`min-h-[48px] w-full ${
              match.you.ready ? "btn-secondary" : "btn-primary"
            }`}
          >
            {isUpdatingReady
              ? "Updating..."
              : match.you.ready
                ? `Cancel ready (waiting for ${opp?.player.display_name ?? "opponent"})`
                : "Ready up"}
          </button>
        </div>
      </div>
    </div>
  );
}
