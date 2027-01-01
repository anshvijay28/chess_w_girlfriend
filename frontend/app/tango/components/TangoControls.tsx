"use client";

import { Eye, HelpCircle, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

type Props = {
  errorMessage: string | null;
  submitError: string | null;
  canRetrySubmit?: boolean;
  isSubmitting: boolean;
  canUndo: boolean;
  canClear: boolean;
  showRevealSolution?: boolean;
  isForfeiting?: boolean;
  onUndo: () => void;
  onClear: () => void;
  onOpenRules: () => void;
  onRevealSolution?: () => void;
  onRetrySubmit?: () => void;
};

export default function TangoControls({
  errorMessage,
  submitError,
  canRetrySubmit = false,
  isSubmitting,
  canUndo,
  canClear,
  showRevealSolution = false,
  isForfeiting = false,
  onUndo,
  onClear,
  onOpenRules,
  onRevealSolution,
  onRetrySubmit,
}: Props) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!confirmClear) return;
    const id = window.setTimeout(() => setConfirmClear(false), 2500);
    return () => window.clearTimeout(id);
  }, [confirmClear]);

  const statusText = submitError ?? errorMessage;

  return (
    <div className="w-full space-y-1.5">
      {/* Fixed-height status line for zero layout shift */}
      <div
        role="status"
        aria-live="polite"
        className="flex h-5 items-center justify-center px-1 text-center text-xs font-medium"
      >
        {isSubmitting ? (
          <span className="text-[var(--fg-muted)]">Verifying board...</span>
        ) : statusText ? (
          <span className="truncate" style={{ color: "var(--danger-fg)" }}>
            {statusText}
          </span>
        ) : (
          <span className="text-[var(--fg-subtle)]">
            Tap to cycle Sun and Moon
          </span>
        )}
      </div>

      {/* Bottom control row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setConfirmClear(false);
              onUndo();
            }}
            disabled={!canUndo}
            className="btn-secondary min-h-[42px] flex-1 px-3 text-xs sm:flex-none"
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
            Undo
          </button>

          <button
            type="button"
            onClick={() => {
              if (!confirmClear) {
                setConfirmClear(true);
                return;
              }
              setConfirmClear(false);
              onClear();
            }}
            disabled={!canClear}
            className="btn-secondary min-h-[42px] flex-1 px-3 text-xs sm:flex-none"
            style={
              confirmClear
                ? {
                    borderColor: "var(--danger-border)",
                    background: "var(--danger-bg)",
                    color: "var(--danger-fg)",
                  }
                : undefined
            }
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            {confirmClear ? "Tap to clear" : "Clear"}
          </button>
        </div>

        {canRetrySubmit && onRetrySubmit ? (
          <button
            type="button"
            onClick={onRetrySubmit}
            disabled={isSubmitting}
            className="btn-primary min-h-[42px] px-3 text-xs"
          >
            Retry submit
          </button>
        ) : showRevealSolution && onRevealSolution ? (
          <button
            type="button"
            onClick={onRevealSolution}
            disabled={isForfeiting}
            className="btn-secondary min-h-[42px] px-3 text-xs"
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
            Reveal solution
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenRules}
            className="btn-secondary min-h-[42px] px-3 text-xs"
          >
            <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
            Rules
          </button>
        )}
      </div>
    </div>
  );
}
