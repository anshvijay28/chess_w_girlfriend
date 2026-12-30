"use client";

import { Dices, RotateCcw } from "lucide-react";
import {
  FILES,
  PIECE_GLYPHS,
  PIECE_NAMES,
  RANKS_BLACK_POV,
  RANKS_WHITE_POV,
  type PieceCode,
} from "@/lib/chess-setup";

type Props = {
  basePieces: Record<string, PieceCode>;
  removedSquares: Set<string>;
  isChess960: boolean;
  orientation: "white" | "black";
  whiteLabel: string;
  blackLabel: string;
  onToggleSquare: (square: string) => void;
  onFischerRandom: () => void;
  onReset: () => void;
};

export default function BoardSetupEditor({
  basePieces,
  removedSquares,
  isChess960,
  orientation,
  whiteLabel,
  blackLabel,
  onToggleSquare,
  onFischerRandom,
  onReset,
}: Props) {
  const ranks = orientation === "white" ? RANKS_WHITE_POV : RANKS_BLACK_POV;
  const files = orientation === "white" ? FILES : [...FILES].reverse();
  const topLabel = orientation === "white" ? `${blackLabel} (Black)` : `${whiteLabel} (White)`;
  const bottomLabel = orientation === "white" ? `${whiteLabel} (White)` : `${blackLabel} (Black)`;

  const removedEntries = Array.from(removedSquares)
    .map((sq) => ({ square: sq, piece: basePieces[sq] }))
    .filter((entry): entry is { square: string; piece: PieceCode } => Boolean(entry.piece));

  const hasChanges = isChess960 || removedEntries.length > 0;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-rose-800">Starting pieces</span>
          {isChess960 && (
            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[11px] font-semibold text-purple-900">
              Fischer Random
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFischerRandom}
            className="inline-flex items-center gap-1.5 rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-xs font-medium text-purple-900 transition hover:bg-purple-100"
          >
            <Dices className="h-3.5 w-3.5" />
            Fischer Random
          </button>
          {hasChanges && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-rose-600">
        Click any piece (except kings) to remove it for odds — click again to add it back.
      </p>

      <div className="mx-auto max-w-[300px]">
        <p className="mb-1 text-center text-[11px] font-medium text-rose-600">
          {topLabel}
        </p>

        <div
          className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-xl border border-rose-200 shadow-xs"
          role="grid"
          aria-label="Starting board editor"
        >
          {ranks.map((rank) =>
            files.map((file) => {
              const square = `${file}${rank}`;
              const fileIdx = FILES.indexOf(file);
              const isLight = (fileIdx + rank) % 2 === 1;
              const basePiece = basePieces[square];
              const isKing = basePiece?.endsWith("K") ?? false;
              const isRemoved = removedSquares.has(square);
              const isToggleable = Boolean(basePiece && !isKing);

              return (
                <button
                  key={square}
                  type="button"
                  disabled={!isToggleable}
                  onClick={() => isToggleable && onToggleSquare(square)}
                  title={
                    !basePiece
                      ? square
                      : isKing
                        ? `${square}: King cannot be removed`
                        : isRemoved
                          ? `Restore ${basePiece[0] === "w" ? "White" : "Black"} ${PIECE_NAMES[basePiece[1]]} on ${square}`
                          : `Remove ${basePiece[0] === "w" ? "White" : "Black"} ${PIECE_NAMES[basePiece[1]]} on ${square}`
                  }
                  className={`relative flex aspect-square items-center justify-center select-none text-[22px] leading-none transition ${
                    isToggleable ? "hover:brightness-95" : "cursor-default"
                  }`}
                  style={{
                    backgroundColor: isLight ? "#f9ebe8" : "#c17f89",
                  }}
                >
                  {basePiece && (
                    <span
                      className={`transition ${
                        isRemoved
                          ? "scale-90 opacity-25"
                          : "drop-shadow-[0_1px_1px_rgba(0,0,0,0.2)]"
                      } ${basePiece[0] === "w" ? "text-white [text-shadow:0_0_2px_#3b1019,0_1px_2px_#3b1019]" : "text-rose-950"}`}
                    >
                      {PIECE_GLYPHS[basePiece]}
                    </span>
                  )}
                  {isRemoved && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold text-rose-950/75">
                      ✕
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <p className="mt-1 text-center text-[11px] font-medium text-rose-600">
          {bottomLabel}
        </p>
      </div>

      {removedEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-rose-500">Removed:</span>
          {removedEntries.map(({ square, piece }) => (
            <button
              key={square}
              type="button"
              onClick={() => onToggleSquare(square)}
              title={`Click to add back ${PIECE_NAMES[piece[1]]} on ${square}`}
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800 hover:bg-rose-100"
            >
              <span>{PIECE_GLYPHS[piece]}</span>
              <span>
                {piece[0] === "w" ? "W" : "B"} {PIECE_NAMES[piece[1]]} ({square})
              </span>
              <span className="text-rose-400">↺</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
