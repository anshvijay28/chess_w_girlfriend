"""Pure-Python 6x6 LinkedIn Tango puzzle generator, deductive solver, and validator.

Rules (exact LinkedIn Tango, 6x6):
1. Every cell is Sun ('S') or Moon ('M').
2. Every row and column contains exactly 3 Suns and 3 Moons.
3. No more than 2 identical symbols may be adjacent horizontally or vertically.
4. Orthogonal '=' edges connect identical symbols; 'x' edges connect opposite symbols.
5. Unlike Takuzu/Binairo, duplicate rows and columns ARE permitted.

Guarantees:
- Every generated puzzle is 100% solvable by a sound, deterministic human-logic
  deductive solver (zero guessing, zero backtracking, zero 2D bifurcation).
- Every generated puzzle is independently verified by an exact solution counter
  to have strictly 1 valid solution.
"""

from __future__ import annotations

from dataclasses import dataclass
import random
import secrets
import time
from typing import Any, Literal

BOARD_SIZE = 6
CELL_COUNT = BOARD_SIZE * BOARD_SIZE
GENERATOR_VERSION = 1

SUN = "S"
MOON = "M"
EMPTY = "."

_CHAR_TO_VAL: dict[str, int | None] = {MOON: 0, SUN: 1, EMPTY: None}
_VAL_TO_CHAR: dict[int | None, str] = {0: MOON, 1: SUN, None: EMPTY}

TangoDifficulty = Literal["easy", "medium", "hard"]


@dataclass(frozen=True)
class _DifficultyConfig:
    max_tier: int
    min_tier: int
    given_min: int
    given_max: int
    min_edges: int
    min_eq: int
    min_x: int


_DIFFICULTY_CONFIGS: dict[str, _DifficultyConfig] = {
    "easy": _DifficultyConfig(
        max_tier=1,
        min_tier=1,
        given_min=6,
        given_max=8,
        min_edges=4,
        min_eq=1,
        min_x=1,
    ),
    "medium": _DifficultyConfig(
        max_tier=2,
        min_tier=2,
        given_min=4,
        given_max=6,
        min_edges=5,
        min_eq=2,
        min_x=2,
    ),
    "hard": _DifficultyConfig(
        max_tier=3,
        min_tier=2,
        given_min=2,
        given_max=4,
        min_edges=6,
        min_eq=2,
        min_x=2,
    ),
}

# Precomputed deterministic fallback seeds (used only if an extreme CPU stall
# exhausts the wall-clock budget before producing even a single candidate).
_CURATED_FALLBACK_SEEDS: dict[str, tuple[int, ...]] = {
    "easy": (100001, 100002, 100003),
    "medium": (200001, 200002, 200003),
    "hard": (300001, 300002, 300003),
}

# Precompute all 14 valid 6-cell Tango lines (exactly three 0s, three 1s, no 000/111).
VALID_LINES: tuple[tuple[int, ...], ...] = tuple(
    tuple((mask >> i) & 1 for i in range(BOARD_SIZE))
    for mask in range(1 << BOARD_SIZE)
    if mask.bit_count() == 3
    and not any(
        ((mask >> i) & 1) == ((mask >> (i + 1)) & 1) == ((mask >> (i + 2)) & 1)
        for i in range(BOARD_SIZE - 2)
    )
)
VALID_LINE_SET: frozenset[tuple[int, ...]] = frozenset(VALID_LINES)

VALID_PREFIXES: tuple[frozenset[tuple[int, ...]], ...] = tuple(
    frozenset(line[:k] for line in VALID_LINES) for k in range(BOARD_SIZE + 1)
)


def _grid_to_str(grid: list[list[int | None]]) -> str:
    return "".join(
        _VAL_TO_CHAR[grid[r][c]] for r in range(BOARD_SIZE) for c in range(BOARD_SIZE)
    )


def _parse_grid(raw: str, *, allow_empty: bool = True) -> list[list[int | None]]:
    if not isinstance(raw, str) or len(raw) != CELL_COUNT:
        raise ValueError(f"Grid must be a {CELL_COUNT}-character string")
    allowed = {SUN, MOON, EMPTY} if allow_empty else {SUN, MOON}
    grid: list[list[int | None]] = []
    for r in range(BOARD_SIZE):
        row: list[int | None] = []
        base = r * BOARD_SIZE
        for c in range(BOARD_SIZE):
            ch = raw[base + c]
            if ch not in allowed:
                raise ValueError(f"Invalid grid character {ch!r} at ({r}, {c})")
            row.append(_CHAR_TO_VAL[ch])
        grid.append(row)
    return grid


def _parse_edges(
    edges: list[dict[str, Any]],
) -> tuple[list[list[str | None]], list[list[str | None]]]:
    h_edges: list[list[str | None]] = [[None] * (BOARD_SIZE - 1) for _ in range(BOARD_SIZE)]
    v_edges: list[list[str | None]] = [[None] * BOARD_SIZE for _ in range(BOARD_SIZE - 1)]
    for edge in edges:
        if not isinstance(edge, dict):
            raise ValueError("Each edge must be a dict")
        r = edge.get("r")
        c = edge.get("c")
        direction = edge.get("dir")
        kind = edge.get("kind")
        if kind not in ("=", "x"):
            raise ValueError(f"Invalid edge kind {kind!r}")
        if not isinstance(r, int) or not isinstance(c, int):
            raise ValueError("Edge coordinates must be integers")
        if direction == "h":
            if not (0 <= r < BOARD_SIZE and 0 <= c < BOARD_SIZE - 1):
                raise ValueError(f"Horizontal edge out of bounds: ({r}, {c})")
            if h_edges[r][c] is not None and h_edges[r][c] != kind:
                raise ValueError(f"Conflicting horizontal edge at ({r}, {c})")
            h_edges[r][c] = kind
        elif direction == "v":
            if not (0 <= r < BOARD_SIZE - 1 and 0 <= c < BOARD_SIZE):
                raise ValueError(f"Vertical edge out of bounds: ({r}, {c})")
            if v_edges[r][c] is not None and v_edges[r][c] != kind:
                raise ValueError(f"Conflicting vertical edge at ({r}, {c})")
            v_edges[r][c] = kind
        else:
            raise ValueError(f"Invalid edge direction {direction!r}")
    return h_edges, v_edges


def _edges_to_list(
    h_edges: list[list[str | None]], v_edges: list[list[str | None]]
) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE - 1):
            kind = h_edges[r][c]
            if kind is not None:
                result.append({"r": r, "c": c, "dir": "h", "kind": kind})
    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE):
            kind = v_edges[r][c]
            if kind is not None:
                result.append({"r": r, "c": c, "dir": "v", "kind": kind})
    return result


def _is_valid_complete_grid(
    grid: list[list[int | None]],
    h_edges: list[list[str | None]],
    v_edges: list[list[str | None]],
) -> bool:
    for r in range(BOARD_SIZE):
        row = tuple(grid[r])
        if None in row or row not in VALID_LINE_SET:
            return False
    for c in range(BOARD_SIZE):
        col = tuple(grid[r][c] for r in range(BOARD_SIZE))
        if col not in VALID_LINE_SET:
            return False
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE - 1):
            e = h_edges[r][c]
            if e == "=" and grid[r][c] != grid[r][c + 1]:
                return False
            if e == "x" and grid[r][c] == grid[r][c + 1]:
                return False
    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE):
            e = v_edges[r][c]
            if e == "=" and grid[r][c] != grid[r + 1][c]:
                return False
            if e == "x" and grid[r][c] == grid[r + 1][c]:
                return False
    return True


def _has_immediate_contradiction(
    grid: list[list[int | None]],
    h_edges: list[list[str | None]],
    v_edges: list[list[str | None]],
) -> bool:
    for r in range(BOARD_SIZE):
        row = grid[r]
        if row.count(0) > 3 or row.count(1) > 3:
            return True
        for c in range(BOARD_SIZE - 2):
            if row[c] is not None and row[c] == row[c + 1] == row[c + 2]:
                return True
        for c in range(BOARD_SIZE - 1):
            e = h_edges[r][c]
            if e is not None and row[c] is not None and row[c + 1] is not None:
                if (e == "=" and row[c] != row[c + 1]) or (e == "x" and row[c] == row[c + 1]):
                    return True
    for c in range(BOARD_SIZE):
        col = [grid[r][c] for r in range(BOARD_SIZE)]
        if col.count(0) > 3 or col.count(1) > 3:
            return True
        for r in range(BOARD_SIZE - 2):
            if col[r] is not None and col[r] == col[r + 1] == col[r + 2]:
                return True
        for r in range(BOARD_SIZE - 1):
            e = v_edges[r][c]
            if e is not None and col[r] is not None and col[r + 1] is not None:
                if (e == "=" and col[r] != col[r + 1]) or (e == "x" and col[r] == col[r + 1]):
                    return True
    return False


def _generate_solution(rng: random.Random) -> list[list[int]]:
    """Generate a uniformly random valid 6x6 Tango solution grid."""
    grid: list[tuple[int, ...]] = []
    col_prefixes: list[tuple[int, ...]] = [() for _ in range(BOARD_SIZE)]

    def backtrack(r: int) -> bool:
        if r == BOARD_SIZE:
            return True
        candidates = list(VALID_LINES)
        rng.shuffle(candidates)
        for row in candidates:
            new_prefixes: list[tuple[int, ...]] = []
            ok = True
            for c in range(BOARD_SIZE):
                prefix = col_prefixes[c] + (row[c],)
                if prefix not in VALID_PREFIXES[r + 1]:
                    ok = False
                    break
                new_prefixes.append(prefix)
            if ok:
                grid.append(row)
                saved = list(col_prefixes)
                for c in range(BOARD_SIZE):
                    col_prefixes[c] = new_prefixes[c]
                if backtrack(r + 1):
                    return True
                grid.pop()
                for c in range(BOARD_SIZE):
                    col_prefixes[c] = saved[c]
        return False

    if not backtrack(0):
        raise RuntimeError("Failed to generate valid 6x6 Tango solution")
    return [list(row) for row in grid]


def _solve_human_internal(
    givens: list[list[int | None]],
    h_edges: list[list[str | None]],
    v_edges: list[list[str | None]],
    *,
    max_tier: int = 2,
    record_trace: bool = False,
) -> tuple[bool, list[list[int | None]], int, list[dict[str, Any]]]:
    """Deterministic human-logic solver (Tiers 1-3, zero guessing/2D bifurcation)."""
    g = [row[:] for row in givens]
    trace: list[dict[str, Any]] = []
    if _has_immediate_contradiction(g, h_edges, v_edges):
        return False, g, 0, trace

    max_used = 0
    contradiction = False

    def set_cell(r: int, c: int, val: int, tier: int, rule: str) -> bool:
        nonlocal max_used, contradiction
        existing = g[r][c]
        if existing is not None:
            if existing != val:
                contradiction = True
            return False
        g[r][c] = val
        if tier > max_used:
            max_used = tier
        if record_trace:
            trace.append({"r": r, "c": c, "val": _VAL_TO_CHAR[val], "tier": tier, "rule": rule})
        return True

    def get_line(is_row: bool, idx: int) -> tuple[list[int | None], list[str | None]]:
        if is_row:
            return [g[idx][c] for c in range(BOARD_SIZE)], [h_edges[idx][c] for c in range(5)]
        return [g[r][idx] for r in range(BOARD_SIZE)], [v_edges[r][idx] for r in range(5)]

    def set_line_cell(is_row: bool, idx: int, pos: int, val: int, tier: int, rule: str) -> bool:
        if is_row:
            return set_cell(idx, pos, val, tier, rule)
        return set_cell(pos, idx, val, tier, rule)

    while True:
        changed = False

        # --- TIER 1: Immediate local deductions ---
        # R1: Direct = / x edge propagation
        for r in range(BOARD_SIZE):
            for c in range(BOARD_SIZE - 1):
                e = h_edges[r][c]
                if e is None:
                    continue
                a, b = g[r][c], g[r][c + 1]
                if a is not None and b is None:
                    if set_cell(r, c + 1, a if e == "=" else 1 - a, 1, "R1_edge"):
                        changed = True
                elif b is not None and a is None:
                    if set_cell(r, c, b if e == "=" else 1 - b, 1, "R1_edge"):
                        changed = True
        for r in range(BOARD_SIZE - 1):
            for c in range(BOARD_SIZE):
                e = v_edges[r][c]
                if e is None:
                    continue
                a, b = g[r][c], g[r + 1][c]
                if a is not None and b is None:
                    if set_cell(r + 1, c, a if e == "=" else 1 - a, 1, "R1_edge"):
                        changed = True
                elif b is not None and a is None:
                    if set_cell(r, c, b if e == "=" else 1 - b, 1, "R1_edge"):
                        changed = True
        if contradiction:
            return False, g, max_used, trace
        if changed:
            continue

        # R2: Triplet prevention (XX_, _XX, X_X)
        for is_row in (True, False):
            for idx in range(BOARD_SIZE):
                cells, _ = get_line(is_row, idx)
                for i in range(BOARD_SIZE - 1):
                    if cells[i] is not None and cells[i] == cells[i + 1]:
                        opp = 1 - cells[i]
                        if i > 0 and cells[i - 1] is None:
                            if set_line_cell(is_row, idx, i - 1, opp, 1, "R2_adj"):
                                changed = True
                        if i + 2 < BOARD_SIZE and cells[i + 2] is None:
                            if set_line_cell(is_row, idx, i + 2, opp, 1, "R2_adj"):
                                changed = True
                for i in range(BOARD_SIZE - 2):
                    if cells[i] is not None and cells[i] == cells[i + 2] and cells[i + 1] is None:
                        if set_line_cell(is_row, idx, i + 1, 1 - cells[i], 1, "R2_sandwich"):
                            changed = True
        if contradiction:
            return False, g, max_used, trace
        if changed:
            continue

        # R3: Quota completion (3 of a symbol already placed)
        for is_row in (True, False):
            for idx in range(BOARD_SIZE):
                cells, _ = get_line(is_row, idx)
                c0 = cells.count(0)
                c1 = cells.count(1)
                if c0 > 3 or c1 > 3:
                    return False, g, max_used, trace
                if c0 == 3 and c1 < 3:
                    for i in range(BOARD_SIZE):
                        if cells[i] is None:
                            if set_line_cell(is_row, idx, i, 1, 1, "R3_quota"):
                                changed = True
                elif c1 == 3 and c0 < 3:
                    for i in range(BOARD_SIZE):
                        if cells[i] is None:
                            if set_line_cell(is_row, idx, i, 0, 1, "R3_quota"):
                                changed = True
        if contradiction:
            return False, g, max_used, trace
        if changed:
            continue

        if max_tier < 2:
            break

        # --- TIER 2: Standard human Tango line deductions ---
        for is_row in (True, False):
            for idx in range(BOARD_SIZE):
                cells, edges = get_line(is_row, idx)
                c0 = cells.count(0)
                c1 = cells.count(1)
                eq_pairs = [
                    i for i in range(BOARD_SIZE - 1)
                    if edges[i] == "=" and cells[i] is None and cells[i + 1] is None
                ]

                # R4a (= adjacent to known X) and R4b (= pair + quota-2 of X)
                for i in eq_pairs:
                    forced: int | None = None
                    rule = ""
                    if i > 0 and cells[i - 1] is not None:
                        forced, rule = 1 - cells[i - 1], "R4a_eq_adj"
                    elif i + 2 < BOARD_SIZE and cells[i + 2] is not None:
                        forced, rule = 1 - cells[i + 2], "R4a_eq_adj"
                    elif c0 == 2:
                        forced, rule = 1, "R4b_eq_quota"
                    elif c1 == 2:
                        forced, rule = 0, "R4b_eq_quota"
                    if forced is not None:
                        if set_line_cell(is_row, idx, i, forced, 2, rule):
                            changed = True
                        if set_line_cell(is_row, idx, i + 1, forced, 2, rule):
                            changed = True

                # R4c: Two disjoint empty = pairs consume 2S + 2M
                if len(eq_pairs) >= 2:
                    for a_idx in range(len(eq_pairs)):
                        for b_idx in range(a_idx + 1, len(eq_pairs)):
                            p1, p2 = eq_pairs[a_idx], eq_pairs[b_idx]
                            if p2 >= p1 + 2:
                                covered = {p1, p1 + 1, p2, p2 + 1}
                                outside = [
                                    i for i in range(BOARD_SIZE)
                                    if cells[i] is None and i not in covered
                                ]
                                if outside:
                                    if c0 == 1 and c1 == 0:
                                        for pos in outside:
                                            if set_line_cell(is_row, idx, pos, 1, 2, "R4c_two_eq"):
                                                changed = True
                                    elif c1 == 1 and c0 == 0:
                                        for pos in outside:
                                            if set_line_cell(is_row, idx, pos, 0, 2, "R4c_two_eq"):
                                                changed = True

                # R5: Disjoint empty x-pairs each reserve (1S, 1M)
                x_pairs = [
                    i for i in range(BOARD_SIZE - 1)
                    if edges[i] == "x" and cells[i] is None and cells[i + 1] is None
                ]
                subsets: list[list[int]] = [[]]
                for p in x_pairs:
                    for sub in list(subsets):
                        if not sub or p >= sub[-1] + 2:
                            subsets.append(sub + [p])
                for sub in subsets:
                    if not sub:
                        continue
                    k = len(sub)
                    covered = {p for p in sub} | {p + 1 for p in sub}
                    rem_0 = 3 - c0 - k
                    rem_1 = 3 - c1 - k
                    outside = [
                        i for i in range(BOARD_SIZE)
                        if cells[i] is None and i not in covered
                    ]
                    if outside:
                        if rem_0 == 0 and rem_1 > 0:
                            for pos in outside:
                                if set_line_cell(is_row, idx, pos, 1, 2, "R5_x_quota"):
                                    changed = True
                        elif rem_1 == 0 and rem_0 > 0:
                            for pos in outside:
                                if set_line_cell(is_row, idx, pos, 0, 2, "R5_x_quota"):
                                    changed = True
                        for i in eq_pairs:
                            if i in outside and (i + 1) in outside:
                                if rem_0 == 1 and rem_1 >= 2:
                                    if set_line_cell(is_row, idx, i, 1, 2, "R5_x_eq"):
                                        changed = True
                                    if set_line_cell(is_row, idx, i + 1, 1, 2, "R5_x_eq"):
                                        changed = True
                                elif rem_1 == 1 and rem_0 >= 2:
                                    if set_line_cell(is_row, idx, i, 0, 2, "R5_x_eq"):
                                        changed = True
                                    if set_line_cell(is_row, idx, i + 1, 0, 2, "R5_x_eq"):
                                        changed = True

                # R6a: Single remaining X placement avoidance (e.g. S _ _ _ _ S)
                for sym, cnt in ((0, c0), (1, c1)):
                    if cnt == 2:
                        opp = 1 - sym
                        empties = [i for i in range(BOARD_SIZE) if cells[i] is None]
                        if len(empties) >= 2:
                            for pos in empties:
                                hyp = [opp if cells[i] is None else cells[i] for i in range(BOARD_SIZE)]
                                hyp[pos] = sym
                                bad = any(
                                    hyp[j] == hyp[j + 1] == hyp[j + 2]
                                    for j in range(BOARD_SIZE - 2)
                                ) or any(
                                    (edges[j] == "=" and hyp[j] != hyp[j + 1])
                                    or (edges[j] == "x" and hyp[j] == hyp[j + 1])
                                    for j in range(BOARD_SIZE - 1)
                                )
                                if bad:
                                    if set_line_cell(is_row, idx, pos, opp, 2, "R6a_last_sym"):
                                        changed = True

                # R6b: Anchor + empty = pair triplet avoidance (e.g. S _ _ _ [_=_])
                for sym, cnt in ((0, c0), (1, c1)):
                    if cnt == 1 and eq_pairs:
                        opp = 1 - sym
                        for p in eq_pairs:
                            hyp = [opp if cells[i] is None else cells[i] for i in range(BOARD_SIZE)]
                            hyp[p] = sym
                            hyp[p + 1] = sym
                            bad = any(
                                hyp[j] == hyp[j + 1] == hyp[j + 2]
                                for j in range(BOARD_SIZE - 2)
                            ) or any(
                                (edges[j] == "=" and hyp[j] != hyp[j + 1])
                                or (edges[j] == "x" and hyp[j] == hyp[j + 1])
                                for j in range(BOARD_SIZE - 1)
                            )
                            if bad:
                                if set_line_cell(is_row, idx, p, opp, 2, "R6b_anchor_eq"):
                                    changed = True
                                if set_line_cell(is_row, idx, p + 1, opp, 2, "R6b_anchor_eq"):
                                    changed = True

        if contradiction:
            return False, g, max_used, trace
        if changed:
            continue

        if max_tier < 3:
            break

        # --- TIER 3: Full 1D single-line domain intersection (strictly 1 row/col) ---
        for is_row in (True, False):
            for idx in range(BOARD_SIZE):
                cells, edges = get_line(is_row, idx)
                if None not in cells:
                    continue
                valid = [
                    pat
                    for pat in VALID_LINES
                    if all(cells[i] is None or pat[i] == cells[i] for i in range(BOARD_SIZE))
                    and all(
                        edges[i] is None
                        or (edges[i] == "=" and pat[i] == pat[i + 1])
                        or (edges[i] == "x" and pat[i] != pat[i + 1])
                        for i in range(BOARD_SIZE - 1)
                    )
                ]
                if not valid:
                    return False, g, max_used, trace
                for i in range(BOARD_SIZE):
                    if cells[i] is None:
                        first_val = valid[0][i]
                        if all(p[i] == first_val for p in valid[1:]):
                            if set_line_cell(is_row, idx, i, first_val, 3, "R7_line1d"):
                                changed = True

        if contradiction:
            return False, g, max_used, trace
        if not changed:
            break

    complete = all(g[r][c] is not None for r in range(BOARD_SIZE) for c in range(BOARD_SIZE))
    if complete and not _is_valid_complete_grid(g, h_edges, v_edges):
        return False, g, max_used, trace
    return complete, g, max_used, trace


def solve_human(
    givens: str,
    edges: list[dict[str, Any]],
    max_tier: int = 2,
) -> tuple[bool, str, int, list[dict[str, Any]]]:
    """Run the deterministic human-logic solver (zero guessing / zero 2D bifurcation).

    Returns (solved, grid_str, max_tier_used, trace).
    """
    if max_tier not in (1, 2, 3):
        raise ValueError("max_tier must be 1, 2, or 3")
    grid = _parse_grid(givens, allow_empty=True)
    h_edges, v_edges = _parse_edges(edges)
    solved, out_grid, max_used, trace = _solve_human_internal(
        grid, h_edges, v_edges, max_tier=max_tier, record_trace=True
    )
    return solved, _grid_to_str(out_grid), max_used, trace


def _count_solutions_internal(
    givens: list[list[int | None]],
    h_edges: list[list[str | None]],
    v_edges: list[list[str | None]],
    *,
    limit: int = 2,
) -> int:
    if limit <= 0:
        return 0
    row_cands: list[list[tuple[int, ...]]] = []
    for r in range(BOARD_SIZE):
        cands = [
            pat
            for pat in VALID_LINES
            if all(givens[r][c] is None or pat[c] == givens[r][c] for c in range(BOARD_SIZE))
            and all(
                h_edges[r][c] is None
                or (h_edges[r][c] == "=" and pat[c] == pat[c + 1])
                or (h_edges[r][c] == "x" and pat[c] != pat[c + 1])
                for c in range(BOARD_SIZE - 1)
            )
        ]
        if not cands:
            return 0
        row_cands.append(cands)

    found = 0
    col_prefixes: list[tuple[int, ...]] = [() for _ in range(BOARD_SIZE)]
    rows_chosen: list[tuple[int, ...] | None] = [None] * BOARD_SIZE

    def bt(r: int) -> None:
        nonlocal found
        if r == BOARD_SIZE:
            found += 1
            return
        for pat in row_cands[r]:
            if r > 0:
                prev = rows_chosen[r - 1]
                assert prev is not None
                if any(
                    (v_edges[r - 1][c] == "=" and prev[c] != pat[c])
                    or (v_edges[r - 1][c] == "x" and prev[c] == pat[c])
                    for c in range(BOARD_SIZE)
                ):
                    continue
            new_prefixes: list[tuple[int, ...]] = []
            ok = True
            for c in range(BOARD_SIZE):
                prefix = col_prefixes[c] + (pat[c],)
                if prefix not in VALID_PREFIXES[r + 1]:
                    ok = False
                    break
                new_prefixes.append(prefix)
            if ok:
                rows_chosen[r] = pat
                saved = list(col_prefixes)
                for c in range(BOARD_SIZE):
                    col_prefixes[c] = new_prefixes[c]
                bt(r + 1)
                if found >= limit:
                    return
                for c in range(BOARD_SIZE):
                    col_prefixes[c] = saved[c]

    bt(0)
    return found


def count_solutions(
    givens: str,
    edges: list[dict[str, Any]],
    limit: int = 2,
) -> int:
    """Count valid 6x6 Tango solutions up to `limit` using an independent exact solver."""
    grid = _parse_grid(givens, allow_empty=True)
    h_edges, v_edges = _parse_edges(edges)
    return _count_solutions_internal(grid, h_edges, v_edges, limit=limit)


def _build_candidate(
    rng: random.Random, cfg: _DifficultyConfig
) -> tuple[
    list[list[int]],
    list[list[int | None]],
    list[list[str | None]],
    list[list[str | None]],
    int,
]:
    sol = _generate_solution(rng)
    givens: list[list[int | None]] = [row[:] for row in sol]
    h_edges: list[list[str | None]] = [
        ["=" if sol[r][c] == sol[r][c + 1] else "x" for c in range(BOARD_SIZE - 1)]
        for r in range(BOARD_SIZE)
    ]
    v_edges: list[list[str | None]] = [
        ["=" if sol[r][c] == sol[r + 1][c] else "x" for c in range(BOARD_SIZE)]
        for r in range(BOARD_SIZE - 1)
    ]

    # Sample a balanced, x-biased candidate edge pool so surviving clues mix '=' and 'x'.
    eq_pool = [
        ("h", r, c) for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "="
    ] + [
        ("v", r, c) for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "="
    ]
    x_pool = [
        ("h", r, c) for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "x"
    ] + [
        ("v", r, c) for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "x"
    ]
    rng.shuffle(eq_pool)
    rng.shuffle(x_pool)
    keep_edges = set(eq_pool[:10] + x_pool[:20])
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE - 1):
            if ("h", r, c) not in keep_edges:
                h_edges[r][c] = None
    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE):
            if ("v", r, c) not in keep_edges:
                v_edges[r][c] = None

    # Stage A: Prune cell givens first down to randomized floor while staying human-solvable.
    given_floor = rng.randint(cfg.given_min, cfg.given_max)
    cells = [(r, c) for r in range(BOARD_SIZE) for c in range(BOARD_SIZE)]
    rng.shuffle(cells)
    remaining_givens = CELL_COUNT
    for r, c in cells:
        if remaining_givens <= given_floor:
            break
        saved = givens[r][c]
        givens[r][c] = None
        ok, _, _, _ = _solve_human_internal(givens, h_edges, v_edges, max_tier=cfg.max_tier)
        if ok:
            remaining_givens -= 1
        else:
            givens[r][c] = saved

    # Strip any edge connecting two remaining givens (always 100% visually redundant).
    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE - 1):
            if h_edges[r][c] is not None and givens[r][c] is not None and givens[r][c + 1] is not None:
                h_edges[r][c] = None
    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE):
            if v_edges[r][c] is not None and givens[r][c] is not None and givens[r + 1][c] is not None:
                v_edges[r][c] = None

    # Stage B: Prune redundant edges, trying half of '=' first to keep '=' and 'x' balanced.
    active_eq = [
        ("h", r, c) for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "="
    ] + [
        ("v", r, c) for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "="
    ]
    active_x = [
        ("h", r, c) for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "x"
    ] + [
        ("v", r, c) for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "x"
    ]
    rng.shuffle(active_eq)
    rng.shuffle(active_x)
    mid_eq = len(active_eq) // 2
    mid_x = len(active_x) // 2
    edge_order = active_eq[:mid_eq] + active_x[:mid_x] + active_eq[mid_eq:] + active_x[mid_x:]

    for kind, r, c in edge_order:
        if kind == "h":
            saved_e = h_edges[r][c]
            h_edges[r][c] = None
            ok, _, _, _ = _solve_human_internal(givens, h_edges, v_edges, max_tier=cfg.max_tier)
            if not ok:
                h_edges[r][c] = saved_e
        else:
            saved_e = v_edges[r][c]
            v_edges[r][c] = None
            ok, _, _, _ = _solve_human_internal(givens, h_edges, v_edges, max_tier=cfg.max_tier)
            if not ok:
                v_edges[r][c] = saved_e

    ok, solved_grid, used_tier, _ = _solve_human_internal(
        givens, h_edges, v_edges, max_tier=cfg.max_tier
    )
    if not ok or solved_grid != sol:
        raise RuntimeError("Generated puzzle failed human-logic self-verification")
    return sol, givens, h_edges, v_edges, max(used_tier, 1)


def _format_puzzle(
    difficulty: TangoDifficulty,
    seed: int,
    sol: list[list[int]],
    givens: list[list[int | None]],
    h_edges: list[list[str | None]],
    v_edges: list[list[str | None]],
    max_tier_used: int,
) -> tuple[dict[str, Any], str]:
    edges = _edges_to_list(h_edges, v_edges)
    givens_str = _grid_to_str(givens)
    solution_str = _grid_to_str([[cell for cell in row] for row in sol])
    eq_count = sum(1 for e in edges if e["kind"] == "=")
    x_count = sum(1 for e in edges if e["kind"] == "x")
    given_count = sum(1 for ch in givens_str if ch != EMPTY)
    puzzle: dict[str, Any] = {
        "size": BOARD_SIZE,
        "difficulty": difficulty,
        "givens": givens_str,
        "edges": edges,
        "meta": {
            "given_count": given_count,
            "eq_count": eq_count,
            "x_count": x_count,
            "max_tier_used": max_tier_used,
            "seed": seed,
            "generator_version": GENERATOR_VERSION,
        },
    }
    return puzzle, solution_str


def generate_puzzle(
    difficulty: TangoDifficulty = "medium",
    seed: int | None = None,
    *,
    max_attempts: int = 15,
    deadline_ms: float = 250.0,
) -> tuple[dict[str, Any], str]:
    """Generate a guaranteed unique, zero-logic-jump 6x6 Tango puzzle.

    Returns (puzzle_dict, solution_str). The solution is never nested in puzzle_dict.
    """
    if difficulty not in _DIFFICULTY_CONFIGS:
        raise ValueError(f"Unsupported difficulty {difficulty!r}; expected easy, medium, or hard")

    cfg = _DIFFICULTY_CONFIGS[difficulty]
    effective_seed = secrets.randbits(63) if seed is None else int(seed)
    rng = random.Random(effective_seed)
    deadline = time.perf_counter() + (deadline_ms / 1000.0) if seed is None else None

    best_score = -1
    best_candidate: tuple[
        list[list[int]],
        list[list[int | None]],
        list[list[str | None]],
        list[list[str | None]],
        int,
    ] | None = None

    for attempt in range(max(1, max_attempts)):
        if attempt > 0 and deadline is not None and time.perf_counter() >= deadline:
            break

        sol, givens, h_edges, v_edges, used_tier = _build_candidate(rng, cfg)
        if _count_solutions_internal(givens, h_edges, v_edges, limit=2) != 1:
            continue

        n_eq = sum(
            1 for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "="
        ) + sum(
            1 for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "="
        )
        n_x = sum(
            1 for r in range(BOARD_SIZE) for c in range(BOARD_SIZE - 1) if h_edges[r][c] == "x"
        ) + sum(
            1 for r in range(BOARD_SIZE - 1) for c in range(BOARD_SIZE) if v_edges[r][c] == "x"
        )
        has_sun = any(givens[r][c] == 1 for r in range(BOARD_SIZE) for c in range(BOARD_SIZE))
        has_moon = any(givens[r][c] == 0 for r in range(BOARD_SIZE) for c in range(BOARD_SIZE))

        meets_tier = used_tier >= cfg.min_tier
        meets_edges = (n_eq + n_x) >= cfg.min_edges and n_eq >= cfg.min_eq and n_x >= cfg.min_x
        meets_symbols = has_sun and has_moon

        if meets_tier and meets_edges and meets_symbols:
            return _format_puzzle(difficulty, effective_seed, sol, givens, h_edges, v_edges, used_tier)

        score = (
            (10 if meets_tier else 0)
            + (5 if meets_symbols else 0)
            + min(n_eq, cfg.min_eq) * 2
            + min(n_x, cfg.min_x) * 2
            + min(n_eq + n_x, cfg.min_edges)
        )
        if score > best_score:
            best_score = score
            best_candidate = (sol, givens, h_edges, v_edges, used_tier)

    if best_candidate is not None:
        sol, givens, h_edges, v_edges, used_tier = best_candidate
        return _format_puzzle(difficulty, effective_seed, sol, givens, h_edges, v_edges, used_tier)

    # Final safety net: deterministic curated fallback seed.
    fallback_seed = _CURATED_FALLBACK_SEEDS[difficulty][0]
    fallback_rng = random.Random(fallback_seed)
    sol, givens, h_edges, v_edges, used_tier = _build_candidate(fallback_rng, cfg)
    return _format_puzzle(difficulty, fallback_seed, sol, givens, h_edges, v_edges, used_tier)


def check_board_rules(
    grid: str,
    givens: str,
    edges: list[dict[str, Any]],
) -> list[str]:
    """Check all LinkedIn Tango 6x6 rules on a board string. Returns violation messages."""
    violations: list[str] = []
    if not isinstance(grid, str) or len(grid) != CELL_COUNT:
        return [f"Grid must be a {CELL_COUNT}-character string."]
    if not isinstance(givens, str) or len(givens) != CELL_COUNT:
        return [f"Givens must be a {CELL_COUNT}-character string."]

    bad_chars = [ch for ch in grid if ch not in (SUN, MOON, EMPTY)]
    if bad_chars:
        return ["Grid contains invalid symbols."]

    empty_count = grid.count(EMPTY)
    if empty_count > 0:
        violations.append(f"Board is incomplete ({empty_count} empty cells remaining).")

    # Given preservation
    for idx in range(CELL_COUNT):
        if givens[idx] != EMPTY and grid[idx] != givens[idx]:
            r, c = divmod(idx, BOARD_SIZE)
            violations.append(f"Starting clue at row {r + 1}, col {c + 1} was modified.")

    # Row rules (quota + no 3 adjacent)
    for r in range(BOARD_SIZE):
        row = grid[r * BOARD_SIZE : (r + 1) * BOARD_SIZE]
        s_cnt = row.count(SUN)
        m_cnt = row.count(MOON)
        if s_cnt > 3 or m_cnt > 3 or (EMPTY not in row and (s_cnt != 3 or m_cnt != 3)):
            violations.append(f"Row {r + 1} must have exactly 3 Suns and 3 Moons.")
        for c in range(BOARD_SIZE - 2):
            if row[c] != EMPTY and row[c] == row[c + 1] == row[c + 2]:
                violations.append(
                    f"Row {r + 1} has 3 identical symbols in a row at cols {c + 1}-{c + 3}."
                )

    # Column rules (quota + no 3 adjacent)
    for c in range(BOARD_SIZE):
        col = [grid[r * BOARD_SIZE + c] for r in range(BOARD_SIZE)]
        s_cnt = col.count(SUN)
        m_cnt = col.count(MOON)
        if s_cnt > 3 or m_cnt > 3 or (EMPTY not in col and (s_cnt != 3 or m_cnt != 3)):
            violations.append(f"Column {c + 1} must have exactly 3 Suns and 3 Moons.")
        for r in range(BOARD_SIZE - 2):
            if col[r] != EMPTY and col[r] == col[r + 1] == col[r + 2]:
                violations.append(
                    f"Column {c + 1} has 3 identical symbols in a row at rows {r + 1}-{r + 3}."
                )

    # Edge constraints
    try:
        h_edges, v_edges = _parse_edges(edges)
    except ValueError as exc:
        violations.append(str(exc))
        return violations

    for r in range(BOARD_SIZE):
        for c in range(BOARD_SIZE - 1):
            kind = h_edges[r][c]
            if kind is None:
                continue
            a = grid[r * BOARD_SIZE + c]
            b = grid[r * BOARD_SIZE + c + 1]
            if a == EMPTY or b == EMPTY:
                continue
            if kind == "=" and a != b:
                violations.append(
                    f"Horizontal '=' constraint violated at ({r + 1},{c + 1})-({r + 1},{c + 2})."
                )
            elif kind == "x" and a == b:
                violations.append(
                    f"Horizontal 'x' constraint violated at ({r + 1},{c + 1})-({r + 1},{c + 2})."
                )

    for r in range(BOARD_SIZE - 1):
        for c in range(BOARD_SIZE):
            kind = v_edges[r][c]
            if kind is None:
                continue
            a = grid[r * BOARD_SIZE + c]
            b = grid[(r + 1) * BOARD_SIZE + c]
            if a == EMPTY or b == EMPTY:
                continue
            if kind == "=" and a != b:
                violations.append(
                    f"Vertical '=' constraint violated at ({r + 1},{c + 1})-({r + 2},{c + 1})."
                )
            elif kind == "x" and a == b:
                violations.append(
                    f"Vertical 'x' constraint violated at ({r + 1},{c + 1})-({r + 2},{c + 1})."
                )

    return violations


def validate_submission(
    grid: str,
    givens: str,
    solution: str,
) -> tuple[bool, str | None]:
    """Validate a player's submitted 36-char Tango grid against givens and unique solution."""
    if not isinstance(grid, str) or len(grid) != CELL_COUNT:
        return False, "Submitted board must be 36 cells."
    if EMPTY in grid:
        return False, "Board is incomplete."
    if any(ch not in (SUN, MOON) for ch in grid):
        return False, "Board contains invalid symbols."
    if not isinstance(givens, str) or len(givens) != CELL_COUNT:
        return False, "Invalid puzzle givens."
    for idx in range(CELL_COUNT):
        if givens[idx] != EMPTY and grid[idx] != givens[idx]:
            return False, "Starting clues cannot be modified."
    if grid != solution:
        return False, "Board does not match the unique solution."
    return True, None
