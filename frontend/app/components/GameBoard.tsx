"use client";

import { Chess } from "chess.js";
import dynamic from "next/dynamic";
import { useCallback, useMemo, useState } from "react";
import type {
  ChessboardOptions,
  PieceDropHandlerArgs,
  SquareHandlerArgs,
} from "react-chessboard";
import type { ChessGameDetail } from "@/lib/api";
import { useSettings } from "../hooks/useSettings";

const Chessboard = dynamic(
  () => import("react-chessboard").then((mod) => mod.Chessboard),
  { ssr: false }
);

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
    return `rgba(245, 158, 11, ${alpha})`;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type Props = {
  game: ChessGameDetail;
  onMove: (from: string, to: string, promotion?: string) => Promise<void>;
  disabled?: boolean;
  overrideFen?: string | null;
  belowBoard?: React.ReactNode;
};

export default function GameBoard({
  game,
  onMove,
  disabled,
  overrideFen,
  belowBoard,
}: Props) {
  const { chessSettings } = useSettings();
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    baseFen: string;
  } | null>(null);
  const [optimisticMove, setOptimisticMove] = useState<{
    baseFen: string;
    nextFen: string;
  } | null>(null);
  const [highlightsState, setHighlightsState] = useState<{
    baseFen: string;
    squares: Record<string, string>;
  }>({ baseFen: game.fen, squares: {} });

  const orientation = game.your_color === "b" ? "black" : "white";
  const isReviewing = Boolean(overrideFen);
  const baseFen = overrideFen ?? game.fen;
  const canPlay = !disabled && !isReviewing && game.is_your_turn && !game.is_game_over;
  const instantAnimations = chessSettings.animationSpeed === "instant";

  const activePromotion =
    !isReviewing && pendingPromotion && pendingPromotion.baseFen === game.fen
      ? pendingPromotion
      : null;

  const displayedFen =
    !isReviewing && optimisticMove && optimisticMove.baseFen === game.fen
      ? optimisticMove.nextFen
      : baseFen;

  const highlightedSquares = useMemo(
    () => (highlightsState.baseFen === baseFen ? highlightsState.squares : {}),
    [highlightsState, baseFen]
  );

  const clearHighlights = useCallback(() => {
    setHighlightsState({ baseFen, squares: {} });
  }, [baseFen]);

  const submitMove = useCallback(
    (from: string, to: string, nextFen: string, promotion?: string) => {
      setOptimisticMove({ baseFen: game.fen, nextFen });
      void onMove(from, to, promotion).finally(() => {
        setOptimisticMove((current) =>
          current && current.baseFen === game.fen ? null : current
        );
      });
    },
    [game.fen, onMove]
  );

  const onPieceDrop = useCallback(
    ({ piece, sourceSquare, targetSquare }: PieceDropHandlerArgs) => {
      if (!canPlay || !targetSquare || sourceSquare === targetSquare) {
        return false;
      }

      const chess = new Chess(game.fen);
      const isPawn = piece.pieceType.endsWith("P");
      const isPromotionRank =
        (game.your_color === "w" && targetSquare[1] === "8") ||
        (game.your_color === "b" && targetSquare[1] === "1");

      if (isPawn && isPromotionRank) {
        try {
          chess.move({ from: sourceSquare, to: targetSquare, promotion: "q" });
        } catch {
          return false;
        }
        setPendingPromotion({
          from: sourceSquare,
          to: targetSquare,
          baseFen: game.fen,
        });
        return false;
      }

      try {
        chess.move({ from: sourceSquare, to: targetSquare });
      } catch {
        // chess.js v1 does not support Chess960 castling (e.g. King onto own Rook);
        // let the authoritative python-chess backend validate King moves in Chess960.
        if (game.is_chess960 && piece.pieceType.endsWith("K")) {
          clearHighlights();
          void onMove(sourceSquare, targetSquare);
          return true;
        }
        return false;
      }

      clearHighlights();
      submitMove(sourceSquare, targetSquare, chess.fen());
      return true;
    },
    [
      canPlay,
      clearHighlights,
      game.fen,
      game.is_chess960,
      game.your_color,
      onMove,
      submitMove,
    ]
  );

  const onSquareClick = useCallback(() => {
    if (Object.keys(highlightedSquares).length > 0) {
      clearHighlights();
    }
  }, [clearHighlights, highlightedSquares]);

  const onSquareRightClick = useCallback(
    ({ square }: SquareHandlerArgs) => {
      const highlightColor = hexToRgba(chessSettings.arrowColor, 0.45);
      setHighlightsState((prev) => {
        const current = prev.baseFen === baseFen ? { ...prev.squares } : {};
        if (current[square]) {
          delete current[square];
        } else {
          current[square] = highlightColor;
        }
        return { baseFen, squares: current };
      });
    },
    [baseFen, chessSettings.arrowColor]
  );

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    for (const [sq, bg] of Object.entries(highlightedSquares)) {
      styles[sq] = { backgroundColor: bg };
    }
    return styles;
  }, [highlightedSquares]);

  const boardOptions: ChessboardOptions = useMemo(
    () => ({
      position: displayedFen,
      boardOrientation: orientation,
      allowDragging: canPlay,
      showAnimations: !instantAnimations,
      animationDurationInMs: instantAnimations ? 0 : 300,
      allowDrawingArrows: true,
      clearArrowsOnClick: true,
      clearArrowsOnPositionChange: true,
      arrowOptions: {
        color: chessSettings.arrowColor,
        secondaryColor: chessSettings.secondaryArrowColor,
        tertiaryColor: chessSettings.tertiaryArrowColor,
        arrowLengthReducerDenominator: 8,
        sameTargetArrowLengthReducerDenominator: 3,
        arrowWidthDenominator: 5,
        activeArrowWidthMultiplier: 0.9,
        opacity: 0.72,
        activeOpacity: 0.55,
        arrowStartOffset: 0,
      },
      squareStyles,
      onPieceDrop,
      onSquareClick,
      onSquareRightClick,
      boardStyle: {
        borderRadius: "10px",
        boxShadow: "var(--shadow-md)",
      },
      darkSquareStyle: { backgroundColor: "var(--board-dark)" },
      lightSquareStyle: { backgroundColor: "var(--board-light)" },
    }),
    [
      canPlay,
      chessSettings.arrowColor,
      chessSettings.secondaryArrowColor,
      chessSettings.tertiaryArrowColor,
      displayedFen,
      instantAnimations,
      onPieceDrop,
      onSquareClick,
      onSquareRightClick,
      orientation,
      squareStyles,
    ]
  );

  return (
    <div className="w-full">
      {/* Dedicated 1:1 wrapper prevents react-chessboard's height:100% from stretching over siblings or offsetting the SVG arrow overlay */}
      <div
        className={`aspect-square w-full overflow-hidden rounded-[10px] border border-[var(--border)] ${
          canPlay ? "touch-none" : ""
        }`}
      >
        <Chessboard options={boardOptions} />
      </div>

      {belowBoard && <div className="mt-2">{belowBoard}</div>}

      {activePromotion && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
          <span className="text-xs font-medium text-[var(--fg-muted)]">
            Promote pawn:
          </span>
          {(["q", "r", "b", "n"] as const).map((piece) => (
            <button
              key={piece}
              type="button"
              className="btn-secondary px-3 py-1 font-mono text-xs"
              onClick={() => {
                const chess = new Chess(game.fen);
                try {
                  chess.move({
                    from: activePromotion.from,
                    to: activePromotion.to,
                    promotion: piece,
                  });
                  clearHighlights();
                  submitMove(
                    activePromotion.from,
                    activePromotion.to,
                    chess.fen(),
                    piece
                  );
                } catch {
                  // board changed before promotion was selected
                }
                setPendingPromotion(null);
              }}
            >
              {piece.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            className="rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--surface-subtle)]"
            onClick={() => setPendingPromotion(null)}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}
