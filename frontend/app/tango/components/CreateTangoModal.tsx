"use client";

import { Swords, User, X } from "lucide-react";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import type {
  CreateTangoMatchOptions,
  TangoDifficulty,
  TangoMode,
} from "@/lib/tango/types";

const DIFFICULTY_OPTIONS: {
  value: TangoDifficulty;
  label: string;
  description: string;
}[] = [
  {
    value: "easy",
    label: "Easy",
    description: "Direct edge clues and triplet rules.",
  },
  {
    value: "medium",
    label: "Medium",
    description: "Balanced LinkedIn Tango logic.",
  },
  {
    value: "hard",
    label: "Hard",
    description: "Fewer givens with deeper row and column deductions.",
  },
];

type Props = {
  open: boolean;
  defaultMode?: TangoMode;
  isCreating: boolean;
  onClose: () => void;
  onCreate: (options: CreateTangoMatchOptions) => Promise<void>;
};

export default function CreateTangoModal({
  open,
  defaultMode = "versus",
  isCreating,
  onClose,
  onCreate,
}: Props) {
  const [mode, setMode] = useState<TangoMode>(defaultMode);
  const [difficulty, setDifficulty] = useState<TangoDifficulty>("medium");
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isCreating) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isCreating, onClose]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await onCreate({
        mode,
        difficulty,
        title: title.trim() || null,
      });
      setTitle("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create Tango match."
      );
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tango-title"
      onClick={() => {
        if (!isCreating) onClose();
      }}
    >
      <div
        className="surface-card w-full max-w-md p-5 sm:p-6"
        style={{ boxShadow: "var(--shadow-md)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="create-tango-title"
            className="text-base font-semibold text-[var(--fg)]"
          >
            New Tango match
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--fg-muted)] transition-colors hover:bg-[var(--surface-subtle)] hover:text-[var(--fg)]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--fg-muted)]">
              Mode
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode("versus")}
                aria-pressed={mode === "versus"}
                className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors"
                style={
                  mode === "versus"
                    ? {
                        borderColor: "var(--accent)",
                        background: "var(--accent-soft)",
                        color: "var(--accent-fg)",
                      }
                    : {
                        borderColor: "var(--border)",
                        background: "var(--surface)",
                        color: "var(--fg-muted)",
                      }
                }
              >
                <Swords className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <div>
                  <p className="leading-tight">Versus</p>
                  <p className="text-[11px] font-normal opacity-80">
                    Head-to-head race
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode("solo")}
                aria-pressed={mode === "solo"}
                className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors"
                style={
                  mode === "solo"
                    ? {
                        borderColor: "var(--accent)",
                        background: "var(--accent-soft)",
                        color: "var(--accent-fg)",
                      }
                    : {
                        borderColor: "var(--border)",
                        background: "var(--surface)",
                        color: "var(--fg-muted)",
                      }
                }
              >
                <User className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <div>
                  <p className="leading-tight">Solo</p>
                  <p className="text-[11px] font-normal opacity-80">
                    Unranked practice
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <span className="block text-xs font-medium text-[var(--fg-muted)]">
              Difficulty
            </span>
            <div className="space-y-2">
              {DIFFICULTY_OPTIONS.map((opt) => {
                const selected = difficulty === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDifficulty(opt.value)}
                    aria-pressed={selected}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors"
                    style={
                      selected
                        ? {
                            borderColor: "var(--accent)",
                            background: "var(--accent-soft)",
                          }
                        : {
                            borderColor: "var(--border)",
                            background: "var(--surface)",
                          }
                    }
                  >
                    <div>
                      <p className="text-sm font-semibold text-[var(--fg)]">
                        {opt.label}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {opt.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="tango-match-title"
              className="block text-xs font-medium text-[var(--fg-muted)]"
            >
              Match label (optional)
            </label>
            <input
              id="tango-match-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Morning warmup"
              maxLength={80}
              className="field-input"
            />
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

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating}
              className="btn-primary"
            >
              {isCreating
                ? "Generating board..."
                : mode === "solo"
                  ? "Start solo"
                  : "Create match"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
