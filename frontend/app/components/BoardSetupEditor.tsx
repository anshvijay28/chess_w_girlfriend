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
  const topLabel =
    orientation === "white" ? `${blackLabel} (Black)` : `${whiteLabel} (White)`;
  const bottomLabel =
    orientation === "white" ? `${whiteLabel} (White)` : `${blackLabel} (Black)`;

  const removedEntries = Array.from(removedSquares)
    .map((sq) => ({ square: sq, piece: basePieces[sq] }))
    .filter((entry): entry is { square: string; piece: PieceCode } =>
      Boolean(entry.piece)
    );

  const hasChanges = isChess960 || removedEntries.length > 0;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-[var(--fg)]">
            Starting pieces
          </span>
          {isChess960 && (
            <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-fg)]">
              Fischer Random
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onFischerRandom}
            className="btn-secondary px-2.5 py-1 text-xs"
          >
            <Dices className="h-3.5 w-3.5" strokeWidth={1.75} />
            Fischer Random
          </button>
          {hasChanges && (
            <button
              type="button"
              onClick={onReset}
              className="btn-secondary px-2.5 py-1 text-xs"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
              Reset
            </button>
          )}
        </div>
      </div>

      <p className="text-xs text-[var(--fg-muted)]">
        Click any piece (except kings) to remove it for odds. Click again to
        restore it.
      </p>

      <div className="mx-auto max-w-[292px]">
        <p className="mb-1 text-center text-[11px] font-medium text-[var(--fg-muted)]">
          {topLabel}
        </p>

        <div
          className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-lg border border-[var(--border-strong)]"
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
                  className={`relative flex aspect-square items-center justify-center select-none text-[21px] leading-none transition ${
                    isToggleable ? "hover:brightness-95" : "cursor-default"
                  }`}
                  style={{
                    backgroundColor: isLight
                      ? "var(--board-light)"
                      : "var(--board-dark)",
                  }}
                >
                  {basePiece && (
                    <span
                      className={`transition ${
                        isRemoved ? "scale-90 opacity-25" : ""
                      } ${
                        basePiece[0] === "w"
                          ? "text-white [text-shadow:0_0_2px_#141416,0_1px_2px_#141416]"
                          : "text-[#141416]"
                      }`}
                    >
                      {PIECE_GLYPHS[basePiece]}
                    </span>
                  )}
                  {isRemoved && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[11px] font-bold text-[#141416]/80">
                      ✕
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <p className="mt-1 text-center text-[11px] font-medium text-[var(--fg-muted)]">
          {bottomLabel}
        </p>
      </div>

      {removedEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="text-[11px] text-[var(--fg-subtle)]">Removed:</span>
          {removedEntries.map(({ square, piece }) => (
            <button
              key={square}
              type="button"
              onClick={() => onToggleSquare(square)}
              title={`Restore ${PIECE_NAMES[piece[1]]} on ${square}`}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)] hover:bg-[var(--surface-subtle)]"
            >
              <span>{PIECE_GLYPHS[piece]}</span>
              <span className="font-mono">
                {piece[0] === "w" ? "W" : "B"} {PIECE_NAMES[piece[1]]} ({square})
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
