"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { TangoGlyph } from "./TangoGlyph";

type Props = {
  open: boolean;
  onClose: () => void;
};

export default function TangoRulesModal({ open, onClose }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tango-rules-title"
      onClick={onClose}
    >
      <div
        className="surface-card w-full max-w-md p-5 sm:p-6"
        style={{ boxShadow: "var(--shadow-md)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="tango-rules-title"
            className="text-base font-semibold text-[var(--fg)]"
          >
            How to play Tango
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rules"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <div className="mt-4 space-y-3.5 text-sm text-[var(--fg-muted)]">
          <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="mt-0.5 flex shrink-0 items-center gap-1">
              <TangoGlyph symbol="S" className="h-5 w-5" />
              <TangoGlyph symbol="M" className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold text-[var(--fg)]">
                3 Suns and 3 Moons
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">
                Every row and every column must contain exactly 3 Suns and 3
                Moons.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <span className="mt-0.5 inline-flex h-6 shrink-0 items-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 font-mono text-xs font-semibold text-[var(--fg)]">
              Max 2
            </span>
            <div>
              <p className="font-semibold text-[var(--fg)]">
                No three in a row
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">
                No more than 2 identical symbols may sit directly next to each
                other horizontally or vertically.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <div className="mt-0.5 flex shrink-0 items-center gap-1">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs font-bold text-[var(--fg)]">
                =
              </span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--surface)] font-mono text-xs font-bold text-[var(--fg)]">
                x
              </span>
            </div>
            <div>
              <p className="font-semibold text-[var(--fg)]">
                Edge clues
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">
                Cells separated by = must be the same symbol. Cells separated by
                x must be opposite symbols.
              </p>
            </div>
          </div>

          <p className="text-xs text-[var(--fg-subtle)]">
            Controls: tap to cycle empty, Sun, Moon. On desktop, right-click
            reverses the cycle, S and M place symbols directly, and Ctrl+Z or
            Cmd+Z undoes.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="btn-primary px-4 py-2 text-sm"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
