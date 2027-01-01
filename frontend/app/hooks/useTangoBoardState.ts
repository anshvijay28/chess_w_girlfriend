"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { TangoCellValue, TangoPuzzle } from "@/lib/tango/types";
import {
  parseGridString,
  serializeGrid,
  validateTangoGrid,
  type TangoValidationResult,
} from "@/lib/tango/validator";
import type { TangoSettings } from "./useSettings";

type UndoEntry = { index: number; prev: TangoCellValue };

const EMPTY_SET_NUM = new Set<number>();
const EMPTY_SET_STR = new Set<string>();
const EMPTY_VALIDATION: TangoValidationResult = {
  isValid: true,
  isComplete: false,
  filledCount: 0,
  violatedCells: EMPTY_SET_NUM,
  violatedEdges: EMPTY_SET_STR,
  violatedRows: [],
  violatedCols: [],
  primaryMessage: null,
};

function draftStorageKey(matchId: string, playerSlug?: string): string {
  return `tango_draft:${matchId}:${playerSlug ?? "guest"}`;
}

function loadInitialCells(
  matchId: string,
  playerSlug: string | undefined,
  puzzle: TangoPuzzle | null
): TangoCellValue[] {
  if (!puzzle) return new Array(36).fill(".");
  const base = parseGridString(puzzle.givens);
  if (typeof window === "undefined") return base;
  try {
    const saved = window.sessionStorage.getItem(
      draftStorageKey(matchId, playerSlug)
    );
    if (!saved || saved.length !== 36) return base;
    const parsed = parseGridString(saved);
    for (let i = 0; i < 36; i++) {
      if (base[i] !== "." && parsed[i] !== base[i]) {
        return base;
      }
    }
    return parsed;
  } catch {
    return base;
  }
}

function saveDraft(
  matchId: string,
  playerSlug: string | undefined,
  cells: TangoCellValue[]
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      draftStorageKey(matchId, playerSlug),
      serializeGrid(cells)
    );
  } catch {
    // ignore storage errors
  }
}

type UseTangoBoardStateParams = {
  matchId: string;
  playerSlug: string | undefined;
  puzzle: TangoPuzzle | null;
  locked: boolean;
  settings: TangoSettings;
  onComplete: (gridString: string) => void;
  onFilledCountChange?: (filledCount: number) => void;
};

export function useTangoBoardState({
  matchId,
  playerSlug,
  puzzle,
  locked,
  settings,
  onComplete,
  onFilledCountChange,
}: UseTangoBoardStateParams) {
  const puzzleKey = puzzle ? `${matchId}:${puzzle.givens}` : "";
  const [boardState, setBoardState] = useState<{
    key: string;
    cells: TangoCellValue[];
    undoStack: UndoEntry[][];
  }>(() => ({
    key: puzzleKey,
    cells: loadInitialCells(matchId, playerSlug, puzzle),
    undoStack: [],
  }));

  // Reset board cleanly if matchId/puzzle changes (derived pattern avoids setState-in-effect)
  const effectiveState =
    boardState.key === puzzleKey
      ? boardState
      : {
          key: puzzleKey,
          cells: loadInitialCells(matchId, playerSlug, puzzle),
          undoStack: [] as UndoEntry[][],
        };

  const cells = effectiveState.cells;
  const undoStack = effectiveState.undoStack;

  const hasAutoSubmittedRef = useRef(false);
  const lastPuzzleKeyRef = useRef(puzzleKey);
  useEffect(() => {
    if (lastPuzzleKeyRef.current !== puzzleKey) {
      lastPuzzleKeyRef.current = puzzleKey;
      hasAutoSubmittedRef.current = false;
    }
  }, [puzzleKey]);

  const givenMask = useMemo<boolean[]>(() => {
    if (!puzzle) return new Array(36).fill(false);
    return Array.from({ length: 36 }, (_, i) => puzzle.givens[i] !== ".");
  }, [puzzle]);

  const rawValidation = useMemo<TangoValidationResult>(() => {
    if (!puzzle) return EMPTY_VALIDATION;
    return validateTangoGrid(cells, puzzle.edges);
  }, [cells, puzzle]);

  // Debounced violation display so cycling empty -> Sun -> Moon never flashes red prematurely.
  // Resolved violations clear immediately; 36/36 invalid boards show immediately.
  const [delayedErrorReady, setDelayedErrorReady] = useState(false);

  const errorSignature = useMemo(() => {
    if (rawValidation.isValid) return "";
    return [
      Array.from(rawValidation.violatedCells).sort((a, b) => a - b).join(","),
      Array.from(rawValidation.violatedEdges).sort().join(","),
    ].join("|");
  }, [rawValidation]);

  useEffect(() => {
    if (!errorSignature) {
      return;
    }
    if (settings.errorDelayMs === 0 || rawValidation.filledCount === 36) {
      return;
    }
    const timer = window.setTimeout(() => {
      setDelayedErrorReady(true);
    }, settings.errorDelayMs);
    return () => {
      window.clearTimeout(timer);
      setDelayedErrorReady(false);
    };
  }, [errorSignature, settings.errorDelayMs, rawValidation.filledCount]);

  const showErrorsNow = useMemo(() => {
    if (rawValidation.isValid) return false;
    if (rawValidation.filledCount === 36) return true;
    if (!settings.showRuleErrors) return false;
    if (settings.errorDelayMs === 0) return true;
    return delayedErrorReady;
  }, [
    rawValidation.isValid,
    rawValidation.filledCount,
    settings.showRuleErrors,
    settings.errorDelayMs,
    delayedErrorReady,
  ]);

  const displayedValidation: TangoValidationResult = showErrorsNow
    ? rawValidation
    : {
        ...rawValidation,
        violatedCells: EMPTY_SET_NUM,
        violatedEdges: EMPTY_SET_STR,
        violatedRows: [],
        violatedCols: [],
        primaryMessage: null,
      };

  const commitCells = useCallback(
    (nextCells: TangoCellValue[], undoBatch: UndoEntry[]) => {
      if (!puzzle) return;
      saveDraft(matchId, playerSlug, nextCells);
      setBoardState((prev) => {
        const baseStack = prev.key === puzzleKey ? prev.undoStack : [];
        const nextStack =
          undoBatch.length > 0
            ? [...baseStack.slice(-199), undoBatch]
            : baseStack;
        return {
          key: puzzleKey,
          cells: nextCells,
          undoStack: nextStack,
        };
      });

      const nextValidation = validateTangoGrid(nextCells, puzzle.edges);
      onFilledCountChange?.(nextValidation.filledCount);

      if (nextValidation.isComplete && !hasAutoSubmittedRef.current) {
        hasAutoSubmittedRef.current = true;
        onComplete(serializeGrid(nextCells));
      }
    },
    [matchId, playerSlug, puzzle, puzzleKey, onComplete, onFilledCountChange]
  );

  const cycleCell = useCallback(
    (index: number, reverse: boolean = false) => {
      if (locked || !puzzle || givenMask[index]) return;
      const prevVal = cells[index];
      const order: TangoCellValue[] =
        settings.tapOrder === "moon-first" ? [".", "M", "S"] : [".", "S", "M"];
      const pos = order.indexOf(prevVal);
      const nextPos = reverse ? (pos + 2) % 3 : (pos + 1) % 3;
      const nextVal = order[nextPos];

      if (
        settings.hapticFeedback &&
        typeof navigator !== "undefined" &&
        typeof navigator.vibrate === "function"
      ) {
        navigator.vibrate(8);
      }

      const nextCells = cells.slice();
      nextCells[index] = nextVal;
      commitCells(nextCells, [{ index, prev: prevVal }]);
    },
    [
      locked,
      puzzle,
      givenMask,
      cells,
      settings.tapOrder,
      settings.hapticFeedback,
      commitCells,
    ]
  );

  const setCellValue = useCallback(
    (index: number, value: TangoCellValue) => {
      if (locked || !puzzle || givenMask[index]) return;
      const prevVal = cells[index];
      if (prevVal === value) return;
      const nextCells = cells.slice();
      nextCells[index] = value;
      commitCells(nextCells, [{ index, prev: prevVal }]);
    },
    [locked, puzzle, givenMask, cells, commitCells]
  );

  const undo = useCallback(() => {
    if (locked || !puzzle || undoStack.length === 0) return;
    const lastBatch = undoStack[undoStack.length - 1];
    const nextCells = cells.slice();
    for (const entry of lastBatch) {
      if (!givenMask[entry.index]) {
        nextCells[entry.index] = entry.prev;
      }
    }
    saveDraft(matchId, playerSlug, nextCells);
    setBoardState({
      key: puzzleKey,
      cells: nextCells,
      undoStack: undoStack.slice(0, -1),
    });
    const nextValidation = validateTangoGrid(nextCells, puzzle.edges);
    onFilledCountChange?.(nextValidation.filledCount);
  }, [
    locked,
    puzzle,
    undoStack,
    cells,
    givenMask,
    matchId,
    playerSlug,
    puzzleKey,
    onFilledCountChange,
  ]);

  const clearEditable = useCallback(() => {
    if (locked || !puzzle) return;
    const batch: UndoEntry[] = [];
    const nextCells = cells.slice();
    for (let i = 0; i < 36; i++) {
      if (!givenMask[i] && nextCells[i] !== ".") {
        batch.push({ index: i, prev: nextCells[i] });
        nextCells[i] = ".";
      }
    }
    if (batch.length === 0) return;
    commitCells(nextCells, batch);
  }, [locked, puzzle, cells, givenMask, commitCells]);

  const resetAutoSubmitGuard = useCallback(() => {
    hasAutoSubmittedRef.current = false;
  }, []);

  const editableFilledCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < 36; i++) {
      if (!givenMask[i] && cells[i] !== ".") count++;
    }
    return count;
  }, [cells, givenMask]);

  return {
    cells,
    givenMask,
    validation: displayedValidation,
    rawValidation,
    canUndo: undoStack.length > 0 && !locked,
    canClear: editableFilledCount > 0 && !locked,
    cycleCell,
    setCellValue,
    undo,
    clearEditable,
    resetAutoSubmitGuard,
  };
}
