"use client";

import { Clock, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ApiError,
  type ColorChoice,
  type CreateGameOptions,
  type TimeControlPreset,
} from "@/lib/api";
import {
  STANDARD_BACK_RANK,
  buildPiecesFromBackRank,
  generateFischerRandomBackRank,
  piecesToFen,
  type BackRankPiece,
  type PieceCode,
} from "@/lib/chess-setup";
import { useAuth } from "../hooks/useAuth";
import BoardSetupEditor from "./BoardSetupEditor";

const TIME_CONTROL_OPTIONS: {
  value: TimeControlPreset;
  label: string;
  sub: string;
}[] = [
  { value: "none", label: "No timer", sub: "Unlimited" },
  { value: "10+0", label: "10 min", sub: "Rapid" },
  { value: "5+0", label: "5 min", sub: "Blitz" },
  { value: "3+0", label: "3 min", sub: "Blitz" },
  { value: "3+2", label: "3 min + 2s", sub: "Increment" },
  { value: "10+5", label: "10 min + 5s", sub: "Increment" },
];

const COLOR_OPTIONS: { value: ColorChoice; label: string; icon: string }[] = [
  { value: "w", label: "White", icon: "♔" },
  { value: "b", label: "Black", icon: "♚" },
  { value: "auto", label: "Auto", icon: "⇄" },
];

type Props = {
  open: boolean;
  isCreating: boolean;
  onClose: () => void;
  onCreate: (options: CreateGameOptions) => Promise<void>;
};

export default function CreateGameModal({
  open,
  isCreating,
  onClose,
  onCreate,
}: Props) {
  const { player } = useAuth();
  const [title, setTitle] = useState("");
  const [color, setColor] = useState<ColorChoice>("w");
  const [timeControl, setTimeControl] = useState<TimeControlPreset>("none");
  const [backRank, setBackRank] = useState<BackRankPiece[]>(STANDARD_BACK_RANK);
  const [isChess960, setIsChess960] = useState(false);
  const [removedSquares, setRemovedSquares] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const basePieces = useMemo(
    () => buildPiecesFromBackRank(backRank),
    [backRank]
  );

  const activePieces = useMemo(() => {
    const next: Record<string, PieceCode> = {};
    for (const [sq, piece] of Object.entries(basePieces)) {
      if (!removedSquares.has(sq)) {
        next[sq] = piece;
      }
    }
    return next;
  }, [basePieces, removedSquares]);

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

  const myName = player?.display_name ?? "You";
  const otherName = player?.slug === "ansh" ? "Anisha" : "Ansh";
  const whiteLabel =
    color === "w" ? myName : color === "b" ? otherName : "White";
  const blackLabel =
    color === "b" ? myName : color === "w" ? otherName : "Black";
  const boardOrientation = color === "b" ? "black" : "white";

  function handleToggleSquare(square: string) {
    setRemovedSquares((prev) => {
      const next = new Set(prev);
      if (next.has(square)) {
        next.delete(square);
      } else {
        next.add(square);
      }
      return next;
    });
  }

  function handleFischerRandom() {
    setBackRank(generateFischerRandomBackRank());
    setIsChess960(true);
    setRemovedSquares(new Set());
  }

  function handleResetBoard() {
    setBackRank(STANDARD_BACK_RANK);
    setIsChess960(false);
    setRemovedSquares(new Set());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const hasCustom = isChess960 || removedSquares.size > 0;
    try {
      await onCreate({
        title: title.trim() || undefined,
        color,
        time_control: timeControl,
        starting_fen: hasCustom ? piecesToFen(activePieces, isChess960) : undefined,
        is_chess960: isChess960,
      });
      setTitle("");
      handleResetBoard();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create game.");
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-rose-950/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-game-title"
      onClick={() => {
        if (!isCreating) onClose();
      }}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-rose-100 bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="create-game-title" className="font-display text-2xl text-rose-900">
            Create new game
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            aria-label="Close modal"
            className="rounded-full p-1.5 text-rose-500 hover:bg-rose-50 hover:text-rose-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label htmlFor="game-name" className="block text-sm font-medium text-rose-800">
              Game name <span className="font-normal text-rose-500">(optional)</span>
            </label>
            <input
              id="game-name"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Bishop odds match"
              className="mt-1.5 w-full rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm text-rose-950 outline-none ring-rose-300 focus:ring-2"
              autoFocus
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-rose-800">Play as</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {COLOR_OPTIONS.map((opt) => {
                const selected = color === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setColor(opt.value)}
                    aria-pressed={selected}
                    className={`flex flex-col items-center justify-center rounded-xl border px-3 py-2 text-sm transition ${
                      selected
                        ? "border-rose-400 bg-rose-50 font-medium text-rose-900 ring-2 ring-rose-200"
                        : "border-rose-100 bg-white text-rose-700 hover:bg-rose-50/50"
                    }`}
                  >
                    <span className="text-lg leading-none">{opt.icon}</span>
                    <span className="mt-1">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="flex items-center gap-1.5 text-sm font-medium text-rose-800">
              <Clock className="h-4 w-4 text-rose-500" />
              Timer
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TIME_CONTROL_OPTIONS.map((opt) => {
                const selected = timeControl === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setTimeControl(opt.value)}
                    aria-pressed={selected}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      selected
                        ? "border-rose-400 bg-rose-50 ring-2 ring-rose-200"
                        : "border-rose-100 bg-white hover:bg-rose-50/50"
                    }`}
                  >
                    <p className="text-sm font-medium text-rose-900">{opt.label}</p>
                    <p className="text-xs text-rose-500">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-rose-100 bg-rose-50/35 p-4">
            <BoardSetupEditor
              basePieces={basePieces}
              removedSquares={removedSquares}
              isChess960={isChess960}
              orientation={boardOrientation}
              whiteLabel={whiteLabel}
              blackLabel={blackLabel}
              onToggleSquare={handleToggleSquare}
              onFischerRandom={handleFischerRandom}
              onReset={handleResetBoard}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={isCreating}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" disabled={isCreating} className="btn-primary">
              {isCreating ? "Starting..." : "Start game"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
