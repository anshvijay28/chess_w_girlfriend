"use client";

import { memo, useCallback, useRef } from "react";
import type { TangoCellValue, TangoEdge } from "@/lib/tango/types";
import { edgeKey } from "@/lib/tango/validator";
import { TangoGlyph } from "./TangoGlyph";

type CellProps = {
  index: number;
  row: number;
  col: number;
  value: TangoCellValue;
  isGiven: boolean;
  isViolated: boolean;
  isSolutionDiff: boolean;
  disabled: boolean;
  onTap: (index: number, reverse?: boolean) => void;
  onDirectSet: (index: number, value: TangoCellValue) => void;
  onMoveFocus: (index: number, dr: number, dc: number) => void;
  registerRef: (index: number, el: HTMLButtonElement | null) => void;
};

const TangoCell = memo(function TangoCell({
  index,
  row,
  col,
  value,
  isGiven,
  isViolated,
  isSolutionDiff,
  disabled,
  onTap,
  onDirectSet,
  onMoveFocus,
  registerRef,
}: CellProps) {
  const symbolLabel =
    value === "S" ? "Sun" : value === "M" ? "Moon" : "Empty";
  const ariaLabel = `Row ${row + 1} column ${col + 1}, ${symbolLabel}${
    isGiven ? ", locked starting clue" : ""
  }${isViolated ? ", rule violation" : ""}`;

  const interactive = !isGiven && !disabled;

  return (
    <button
      ref={(el) => registerRef(index, el)}
      type="button"
      role="gridcell"
      aria-label={ariaLabel}
      aria-readonly={isGiven || disabled}
      aria-invalid={isViolated || undefined}
      onClick={() => {
        if (interactive) onTap(index, false);
      }}
      onContextMenu={(e) => {
        if (interactive) {
          e.preventDefault();
          onTap(index, true);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          onMoveFocus(index, -1, 0);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          onMoveFocus(index, 1, 0);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          onMoveFocus(index, 0, -1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onMoveFocus(index, 0, 1);
        } else if (interactive && (e.key === "s" || e.key === "S")) {
          e.preventDefault();
          onDirectSet(index, "S");
        } else if (interactive && (e.key === "m" || e.key === "M")) {
          e.preventDefault();
          onDirectSet(index, "M");
        } else if (
          interactive &&
          (e.key === "Backspace" || e.key === "Delete")
        ) {
          e.preventDefault();
          onDirectSet(index, ".");
        }
      }}
      className={`group relative flex items-center justify-center border-[0.5px] border-[var(--border)] select-none transition-colors focus-visible:z-20 ${
        interactive
          ? "cursor-pointer hover:bg-[var(--surface-subtle)]/70"
          : "cursor-default"
      }`}
      style={{
        touchAction: "manipulation",
        WebkitTapHighlightColor: "transparent",
        background: isViolated
          ? "var(--danger-bg)"
          : isGiven
            ? "var(--tango-given-bg)"
            : "var(--surface)",
        boxShadow: isViolated
          ? "inset 0 0 0 1.5px var(--danger-border)"
          : isSolutionDiff
            ? "inset 0 0 0 1.5px var(--accent-border)"
            : undefined,
      }}
    >
      <span
        className={`flex items-center justify-center transition-transform duration-100 ${
          interactive ? "group-active:scale-90" : ""
        }`}
      >
        {value !== "." && (
          <TangoGlyph
            symbol={value}
            className="h-[54%] w-[54%] min-h-[26px] min-w-[26px] max-h-[40px] max-w-[40px]"
          />
        )}
      </span>

      {isGiven && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1.5 bottom-1.5 h-1.5 w-1.5 rounded-full bg-[var(--fg-subtle)]/55"
        />
      )}

      {isSolutionDiff && !isGiven && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
        />
      )}
    </button>
  );
});

type Props = {
  cells: readonly TangoCellValue[];
  givenMask: readonly boolean[];
  edges: readonly TangoEdge[];
  violatedCells: ReadonlySet<number>;
  violatedEdges: ReadonlySet<string>;
  diffCells?: ReadonlySet<number>;
  disabled?: boolean;
  onTapCell: (index: number, reverse?: boolean) => void;
  onDirectSetCell: (index: number, value: TangoCellValue) => void;
};

export default function TangoBoard({
  cells,
  givenMask,
  edges,
  violatedCells,
  violatedEdges,
  diffCells,
  disabled = false,
  onTapCell,
  onDirectSetCell,
}: Props) {
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const registerRef = useCallback(
    (index: number, el: HTMLButtonElement | null) => {
      cellRefs.current[index] = el;
    },
    []
  );

  const handleMoveFocus = useCallback((index: number, dr: number, dc: number) => {
    const r = Math.floor(index / 6);
    const c = index % 6;
    const nr = (r + dr + 6) % 6;
    const nc = (c + dc + 6) % 6;
    const nextIdx = nr * 6 + nc;
    cellRefs.current[nextIdx]?.focus();
  }, []);

  return (
    <div
      className="relative aspect-square w-full select-none rounded-xl border-[1.5px] border-[var(--border-strong)] bg-[var(--surface)]"
      style={{ boxShadow: "var(--shadow-sm)" }}
    >
      <div
        role="grid"
        aria-label="6 by 6 Tango puzzle board"
        className="grid h-full w-full grid-cols-6 grid-rows-6 overflow-hidden rounded-[10.5px]"
      >
        {cells.map((val, idx) => {
          const r = Math.floor(idx / 6);
          const c = idx % 6;
          return (
            <TangoCell
              key={idx}
              index={idx}
              row={r}
              col={c}
              value={val}
              isGiven={givenMask[idx]}
              isViolated={violatedCells.has(idx)}
              isSolutionDiff={Boolean(diffCells?.has(idx))}
              disabled={disabled}
              onTap={onTapCell}
              onDirectSet={onDirectSetCell}
              onMoveFocus={handleMoveFocus}
              registerRef={registerRef}
            />
          );
        })}
      </div>

      {/* Edge constraints overlay (= same, x opposite) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10"
      >
        {edges.map((edge) => {
          const key = edgeKey(edge);
          const isBroken = violatedEdges.has(key);
          const leftPct =
            edge.dir === "h"
              ? ((edge.c + 1) / 6) * 100
              : ((edge.c + 0.5) / 6) * 100;
          const topPct =
            edge.dir === "h"
              ? ((edge.r + 0.5) / 6) * 100
              : ((edge.r + 1) / 6) * 100;

          return (
            <div
              key={key}
              className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-md border-[1.5px] transition-colors sm:h-6 sm:w-6"
              style={{
                left: `${leftPct}%`,
                top: `${topPct}%`,
                background: isBroken ? "var(--danger-bg)" : "var(--surface)",
                borderColor: isBroken
                  ? "var(--danger-fg)"
                  : "var(--border-strong)",
                color: isBroken ? "var(--danger-fg)" : "var(--fg)",
                boxShadow: "var(--shadow-sm)",
              }}
            >
              {edge.kind === "=" ? (
                <svg
                  viewBox="0 0 12 12"
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <line x1="2.2" y1="4.2" x2="9.8" y2="4.2" />
                  <line x1="2.2" y1="7.8" x2="9.8" y2="7.8" />
                </svg>
              ) : (
                <svg
                  viewBox="0 0 12 12"
                  className="h-3 w-3"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                >
                  <line x1="2.6" y1="2.6" x2="9.4" y2="9.4" />
                  <line x1="9.4" y1="2.6" x2="2.6" y2="9.4" />
                </svg>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
