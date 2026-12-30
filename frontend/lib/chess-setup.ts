export type BackRankPiece = "R" | "N" | "B" | "Q" | "K";
export type PieceCode =
  | "wK"
  | "wQ"
  | "wR"
  | "wB"
  | "wN"
  | "wP"
  | "bK"
  | "bQ"
  | "bR"
  | "bB"
  | "bN"
  | "bP";

export const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
export const RANKS_WHITE_POV = [8, 7, 6, 5, 4, 3, 2, 1] as const;
export const RANKS_BLACK_POV = [1, 2, 3, 4, 5, 6, 7, 8] as const;

export const STANDARD_BACK_RANK: BackRankPiece[] = [
  "R",
  "N",
  "B",
  "Q",
  "K",
  "B",
  "N",
  "R",
];

export const STANDARD_STARTING_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export const PIECE_GLYPHS: Record<PieceCode, string> = {
  wK: "♔",
  wQ: "♕",
  wR: "♖",
  wB: "♗",
  wN: "♘",
  wP: "♙",
  bK: "♚",
  bQ: "♛",
  bR: "♜",
  bB: "♝",
  bN: "♞",
  bP: "♟",
};

export const PIECE_NAMES: Record<string, string> = {
  K: "King",
  Q: "Queen",
  R: "Rook",
  B: "Bishop",
  N: "Knight",
  P: "Pawn",
};

/** Generates a uniform random official Chess960 (Fischer Random) back rank. */
export function generateFischerRandomBackRank(): BackRankPiece[] {
  const rank: (BackRankPiece | null)[] = Array(8).fill(null);

  // 1. Place bishops on opposite-colored squares
  const darkSquares = [0, 2, 4, 6];
  const lightSquares = [1, 3, 5, 7];
  rank[darkSquares[Math.floor(Math.random() * 4)]] = "B";
  rank[lightSquares[Math.floor(Math.random() * 4)]] = "B";

  const emptyIndices = () =>
    rank.map((p, i) => (p === null ? i : -1)).filter((i) => i !== -1);

  // 2. Place Queen on one of the 6 remaining squares
  const qPool = emptyIndices();
  rank[qPool[Math.floor(Math.random() * qPool.length)]] = "Q";

  // 3. Place 2 Knights on the remaining 5 squares
  for (let n = 0; n < 2; n++) {
    const nPool = emptyIndices();
    rank[nPool[Math.floor(Math.random() * nPool.length)]] = "N";
  }

  // 4. Remaining 3 squares left-to-right are Rook, King, Rook
  const rkr = emptyIndices();
  rank[rkr[0]] = "R";
  rank[rkr[1]] = "K";
  rank[rkr[2]] = "R";

  return rank as BackRankPiece[];
}

export function buildPiecesFromBackRank(
  backRank: BackRankPiece[]
): Record<string, PieceCode> {
  const pieces: Record<string, PieceCode> = {};
  FILES.forEach((file, idx) => {
    const piece = backRank[idx];
    pieces[`${file}1`] = `w${piece}` as PieceCode;
    pieces[`${file}2`] = "wP";
    pieces[`${file}7`] = "bP";
    pieces[`${file}8`] = `b${piece}` as PieceCode;
  });
  return pieces;
}

export function parseFenToPieces(fen: string): Record<string, PieceCode> {
  const placement = fen.split(" ")[0] ?? "";
  const ranks = placement.split("/");
  const pieces: Record<string, PieceCode> = {};

  ranks.forEach((rankStr, rIdx) => {
    const rankNum = 8 - rIdx;
    let fileIdx = 0;
    for (const ch of rankStr) {
      if (ch >= "1" && ch <= "8") {
        fileIdx += Number(ch);
      } else {
        const isWhite = ch === ch.toUpperCase();
        const type = ch.toUpperCase();
        const file = FILES[fileIdx];
        if (file && "KQRBNP".includes(type)) {
          pieces[`${file}${rankNum}`] = `${isWhite ? "w" : "b"}${type}` as PieceCode;
        }
        fileIdx += 1;
      }
    }
  });
  return pieces;
}

export function extractBackRankFromPieces(
  pieces: Record<string, PieceCode>
): BackRankPiece[] {
  // Prefer intact rank 1, fall back to rank 8, else standard
  const rank1: BackRankPiece[] = [];
  const rank8: BackRankPiece[] = [];
  for (const file of FILES) {
    const p1 = pieces[`${file}1`];
    const p8 = pieces[`${file}8`];
    if (p1 && p1[0] === "w" && p1[1] !== "P") rank1.push(p1[1] as BackRankPiece);
    if (p8 && p8[0] === "b" && p8[1] !== "P") rank8.push(p8[1] as BackRankPiece);
  }
  if (rank1.length === 8) return rank1;
  if (rank8.length === 8) return rank8;
  return STANDARD_BACK_RANK;
}

export function piecesToFen(
  pieces: Record<string, PieceCode>,
  isChess960: boolean
): string {
  const rows: string[] = [];
  for (let rank = 8; rank >= 1; rank--) {
    let row = "";
    let empty = 0;
    for (const file of FILES) {
      const code = pieces[`${file}${rank}`];
      if (!code) {
        empty += 1;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        const letter = code[1];
        row += code[0] === "w" ? letter : letter.toLowerCase();
      }
    }
    if (empty > 0) row += String(empty);
    rows.push(row);
  }

  let castling = "";
  if (isChess960) {
    const wkIdx = FILES.findIndex((f) => pieces[`${f}1`] === "wK");
    if (wkIdx !== -1) {
      if (FILES.some((f, i) => i > wkIdx && pieces[`${f}1`] === "wR")) castling += "K";
      if (FILES.some((f, i) => i < wkIdx && pieces[`${f}1`] === "wR")) castling += "Q";
    }
    const bkIdx = FILES.findIndex((f) => pieces[`${f}8`] === "bK");
    if (bkIdx !== -1) {
      if (FILES.some((f, i) => i > bkIdx && pieces[`${f}8`] === "bR")) castling += "k";
      if (FILES.some((f, i) => i < bkIdx && pieces[`${f}8`] === "bR")) castling += "q";
    }
  } else {
    if (pieces["e1"] === "wK") {
      if (pieces["h1"] === "wR") castling += "K";
      if (pieces["a1"] === "wR") castling += "Q";
    }
    if (pieces["e8"] === "bK") {
      if (pieces["h8"] === "bR") castling += "k";
      if (pieces["a8"] === "bR") castling += "q";
    }
  }

  return `${rows.join("/")} w ${castling || "-"} - 0 1`;
}
