import type { TangoCellValue, TangoEdge } from "./types";

export type TangoValidationResult = {
  isValid: boolean;
  isComplete: boolean;
  filledCount: number;
  violatedCells: Set<number>;
  violatedEdges: Set<string>;
  violatedRows: number[];
  violatedCols: number[];
  primaryMessage: string | null;
};

export function edgeKey(edge: Pick<TangoEdge, "r" | "c" | "dir">): string {
  return `${edge.dir}:${edge.r}:${edge.c}`;
}

export function parseGridString(raw: string): TangoCellValue[] {
  const cells: TangoCellValue[] = new Array(36).fill(".");
  for (let i = 0; i < Math.min(36, raw.length); i++) {
    const ch = raw[i];
    if (ch === "S" || ch === "M") {
      cells[i] = ch;
    }
  }
  return cells;
}

export function serializeGrid(cells: TangoCellValue[]): string {
  return cells.join("");
}

/**
 * Pure synchronous 6x6 LinkedIn Tango rule validator (<0.1ms).
 * Checks:
 * 1. No 3 consecutive identical symbols horizontally or vertically.
 * 2. At most 3 Suns and 3 Moons in any row or column.
 * 3. All = (same) and x (opposite) edge constraints between filled neighbors.
 */
export function validateTangoGrid(
  cells: readonly TangoCellValue[],
  edges: readonly TangoEdge[]
): TangoValidationResult {
  const violatedCells = new Set<number>();
  const violatedEdges = new Set<string>();
  const violatedRowsSet = new Set<number>();
  const violatedColsSet = new Set<number>();

  let filledCount = 0;
  for (let i = 0; i < 36; i++) {
    if (cells[i] === "S" || cells[i] === "M") {
      filledCount++;
    }
  }

  let firstTripletMsg: string | null = null;
  let firstQuotaMsg: string | null = null;
  let firstEdgeMsg: string | null = null;

  // 1. Check rows: triplets + quota (>3)
  for (let r = 0; r < 6; r++) {
    let suns = 0;
    let moons = 0;
    for (let c = 0; c < 6; c++) {
      const idx = r * 6 + c;
      const val = cells[idx];
      if (val === "S") suns++;
      else if (val === "M") moons++;

      if (c <= 3 && val !== ".") {
        const idx2 = r * 6 + c + 1;
        const idx3 = r * 6 + c + 2;
        if (cells[idx2] === val && cells[idx3] === val) {
          violatedCells.add(idx);
          violatedCells.add(idx2);
          violatedCells.add(idx3);
          if (!firstTripletMsg) {
            firstTripletMsg = `Three ${val === "S" ? "Suns" : "Moons"} in a row on row ${r + 1}`;
          }
        }
      }
    }

    if (suns > 3 || moons > 3) {
      violatedRowsSet.add(r);
      const excessVal: TangoCellValue = suns > 3 ? "S" : "M";
      for (let c = 0; c < 6; c++) {
        const idx = r * 6 + c;
        if (cells[idx] === excessVal) {
          violatedCells.add(idx);
        }
      }
      if (!firstQuotaMsg) {
        firstQuotaMsg = `Row ${r + 1} has more than 3 ${excessVal === "S" ? "Suns" : "Moons"}`;
      }
    }
  }

  // 2. Check columns: triplets + quota (>3)
  for (let c = 0; c < 6; c++) {
    let suns = 0;
    let moons = 0;
    for (let r = 0; r < 6; r++) {
      const idx = r * 6 + c;
      const val = cells[idx];
      if (val === "S") suns++;
      else if (val === "M") moons++;

      if (r <= 3 && val !== ".") {
        const idx2 = (r + 1) * 6 + c;
        const idx3 = (r + 2) * 6 + c;
        if (cells[idx2] === val && cells[idx3] === val) {
          violatedCells.add(idx);
          violatedCells.add(idx2);
          violatedCells.add(idx3);
          if (!firstTripletMsg) {
            firstTripletMsg = `Three ${val === "S" ? "Suns" : "Moons"} in a row in column ${c + 1}`;
          }
        }
      }
    }

    if (suns > 3 || moons > 3) {
      violatedColsSet.add(c);
      const excessVal: TangoCellValue = suns > 3 ? "S" : "M";
      for (let r = 0; r < 6; r++) {
        const idx = r * 6 + c;
        if (cells[idx] === excessVal) {
          violatedCells.add(idx);
        }
      }
      if (!firstQuotaMsg) {
        firstQuotaMsg = `Column ${c + 1} has more than 3 ${excessVal === "S" ? "Suns" : "Moons"}`;
      }
    }
  }

  // 3. Check edge constraints (= same, x opposite)
  for (const edge of edges) {
    const idxA = edge.r * 6 + edge.c;
    const idxB =
      edge.dir === "h" ? edge.r * 6 + (edge.c + 1) : (edge.r + 1) * 6 + edge.c;
    const a = cells[idxA];
    const b = cells[idxB];
    if (a === "." || b === ".") continue;

    const broken =
      (edge.kind === "=" && a !== b) || (edge.kind === "x" && a === b);
    if (broken) {
      violatedEdges.add(edgeKey(edge));
      violatedCells.add(idxA);
      violatedCells.add(idxB);
      if (!firstEdgeMsg) {
        firstEdgeMsg =
          edge.kind === "="
            ? "Cells separated by = must match"
            : "Cells separated by x must be opposite";
      }
    }
  }

  const isValid =
    violatedCells.size === 0 &&
    violatedEdges.size === 0 &&
    violatedRowsSet.size === 0 &&
    violatedColsSet.size === 0;

  const isComplete = isValid && filledCount === 36;
  const primaryMessage = firstEdgeMsg ?? firstTripletMsg ?? firstQuotaMsg ?? null;

  return {
    isValid,
    isComplete,
    filledCount,
    violatedCells,
    violatedEdges,
    violatedRows: Array.from(violatedRowsSet),
    violatedCols: Array.from(violatedColsSet),
    primaryMessage,
  };
}
