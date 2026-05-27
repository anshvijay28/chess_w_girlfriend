"use client";

import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import type { ChessboardOptions, PieceDropHandlerArgs } from "react-chessboard";
import type { ChessGameDetail } from "@/lib/api";

const Chessboard = dynamic(
  () => import("react-chessboard").then((mod) => mod.Chessboard),
  { ssr: false }
);

type Props = {
  game: ChessGameDetail;
  onMove: (from: string, to: string, promotion?: string) => Promise<void>;
  disabled?: boolean;
};

export default function GameBoard({ game, onMove, disabled }: Props) {
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);

  const orientation = game.your_color === "b" ? "black" : "white";
  const canPlay = !disabled && game.is_your_turn && !game.is_game_over;

  const onPieceDrop = useCallback(
    ({ piece, sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (!canPlay || !targetSquare) return false;

      const isPawn = piece.pieceType.endsWith("P");
      const promotes =
        isPawn &&
        ((game.your_color === "w" && targetSquare[1] === "8") ||
          (game.your_color === "b" && targetSquare[1] === "1"));

      if (promotes) {
        setPendingPromotion({ from: sourceSquare, to: targetSquare });
        return false;
      }

      void onMove(sourceSquare, targetSquare);
      return true;
    },
    [canPlay, game.your_color, onMove]
  );

  const boardOptions: ChessboardOptions = useMemo(
    () => ({
      position: game.fen,
      boardOrientation: orientation,
      allowDragging: canPlay,
      onPieceDrop,
      boardStyle: {
        borderRadius: "12px",
        boxShadow: "0 8px 32px rgba(190, 80, 100, 0.15)",
      },
      darkSquareStyle: { backgroundColor: "#c17f89" },
      lightSquareStyle: { backgroundColor: "#f9ebe8" },
    }),
    [game.fen, orientation, canPlay, onPieceDrop]
  );

  return (
    <div className="w-full max-w-[min(100vw-2rem,520px)]">
      <Chessboard options={boardOptions} />

      {pendingPromotion && (
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <p className="w-full text-center text-sm text-rose-700">Promote to:</p>
          {(["q", "r", "b", "n"] as const).map((piece) => (
            <button
              key={piece}
              type="button"
              className="rounded-full bg-rose-100 px-4 py-2 text-sm font-medium text-rose-900 hover:bg-rose-200"
              onClick={() => {
                void onMove(pendingPromotion.from, pendingPromotion.to, piece);
                setPendingPromotion(null);
              }}
            >
              {piece.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            className="rounded-full px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
            onClick={() => setPendingPromotion(null)}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
