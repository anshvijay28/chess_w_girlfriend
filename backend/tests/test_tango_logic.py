"""Comprehensive unit and 500-board stress tests for backend/tango_logic.py."""

from __future__ import annotations

import pathlib
import random
import sys
import time
import unittest

# Ensure backend/ is importable whether invoked from repo root or backend/
_BACKEND_DIR = pathlib.Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

import tango_logic as tl


def _row0_givens(row0: str) -> str:
    """Build a 36-char board with row 0 specified and rows 1-5 empty."""
    assert len(row0) == 6
    return row0 + ("." * 30)


class TestTangoCombinatoricsAndRules(unittest.TestCase):
    def test_valid_lines_count_and_properties(self) -> None:
        self.assertEqual(len(tl.VALID_LINES), 14)
        for line in tl.VALID_LINES:
            self.assertEqual(len(line), 6)
            self.assertEqual(sum(line), 3)
            for i in range(4):
                self.assertFalse(line[i] == line[i + 1] == line[i + 2])

    def test_r1_edge_propagation_h_and_v(self) -> None:
        givens = _row0_givens("S.....")
        edges = [
            {"r": 0, "c": 0, "dir": "h", "kind": "="},
            {"r": 0, "c": 1, "dir": "h", "kind": "x"},
            {"r": 0, "c": 0, "dir": "v", "kind": "x"},
        ]
        _, grid, max_tier, trace = tl.solve_human(givens, edges, max_tier=1)
        self.assertEqual(max_tier, 1)
        self.assertEqual(grid[0], "S")
        self.assertEqual(grid[1], "S")
        self.assertEqual(grid[2], "M")
        self.assertEqual(grid[6], "M")
        self.assertTrue(any(step["rule"] == "R1_edge" for step in trace))

    def test_r2_triplet_prevention_adj_and_sandwich(self) -> None:
        givens = _row0_givens(".SS...")
        _, grid, _, trace = tl.solve_human(givens, [], max_tier=1)
        self.assertEqual(grid[0], "M")
        self.assertEqual(grid[3], "M")
        self.assertTrue(any(step["rule"] == "R2_adj" for step in trace))

        givens2 = _row0_givens("S.S...")
        _, grid2, _, trace2 = tl.solve_human(givens2, [], max_tier=1)
        self.assertEqual(grid2[1], "M")
        self.assertTrue(any(step["rule"] == "R2_sandwich" for step in trace2))

    def test_r3_quota_completion(self) -> None:
        givens = _row0_givens("SMS.S.")
        _, grid, _, trace = tl.solve_human(givens, [], max_tier=1)
        self.assertEqual(grid[:6], "SMSMSM")
        self.assertTrue(any(step["rule"] == "R3_quota" for step in trace))

    def test_r4a_eq_adjacent_to_known(self) -> None:
        givens = _row0_givens("S.....")
        edges = [{"r": 0, "c": 1, "dir": "h", "kind": "="}]
        _, grid, max_tier, trace = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(max_tier, 2)
        self.assertEqual(grid[1], "M")
        self.assertEqual(grid[2], "M")
        self.assertTrue(any(step["rule"] == "R4a_eq_adj" for step in trace))

    def test_r4b_eq_pair_with_quota_two(self) -> None:
        # SMS.[=_] -> 2 Suns placed, index 3 is empty (so R4a does not apply),
        # and (4=5) cannot be SS (would make 4 Suns), so R4b forces MM.
        givens = _row0_givens("SMS...")
        edges = [{"r": 0, "c": 4, "dir": "h", "kind": "="}]
        _, grid, _, trace = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(grid[4], "M")
        self.assertEqual(grid[5], "M")
        self.assertTrue(any(step["rule"] == "R4b_eq_quota" for step in trace))

    def test_r4c_two_disjoint_eq_pairs(self) -> None:
        # .=. .=. . S -> two disjoint = pairs use 2S+2M; S at 5 forces pos 4 = M
        givens = _row0_givens(".....S")
        edges = [
            {"r": 0, "c": 0, "dir": "h", "kind": "="},
            {"r": 0, "c": 2, "dir": "h", "kind": "="},
        ]
        _, grid, _, trace = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(grid[:6], "MMSSMS")
        self.assertTrue(any(step["rule"] == "R4c_two_eq" for step in trace))

    def test_r5_x_pair_virtual_quota_and_eq(self) -> None:
        # S . . [x] S -> 2 Suns + one x-pair (1S+1M) => cols 1 and 2 must be M
        givens = _row0_givens("S....S")
        edges = [{"r": 0, "c": 3, "dir": "h", "kind": "x"}]
        _, grid, _, trace = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(grid[1], "M")
        self.assertEqual(grid[2], "M")
        self.assertTrue(any(step["rule"] == "R5_x_quota" for step in trace))

        # S . [=_] [x] -> 1 Sun + x-pair (1S+1M) leaves 1S+2M for {1,2,3}, so (2=3) must be MM
        givens2 = _row0_givens("S.....")
        edges2 = [
            {"r": 0, "c": 2, "dir": "h", "kind": "="},
            {"r": 0, "c": 4, "dir": "h", "kind": "x"},
        ]
        _, grid2, _, trace2 = tl.solve_human(givens2, edges2, max_tier=2)
        self.assertEqual(grid2[2], "M")
        self.assertEqual(grid2[3], "M")
        self.assertTrue(any(step["rule"] == "R5_x_eq" for step in trace2))

    def test_r6a_last_symbol_triplet_avoidance(self) -> None:
        # Classic S . . . . S -> positions 1 and 4 must be M
        givens = _row0_givens("S....S")
        _, grid, max_tier, trace = tl.solve_human(givens, [], max_tier=2)
        self.assertEqual(max_tier, 2)
        self.assertEqual(grid[:6], "SM..MS")
        self.assertTrue(any(step["rule"] == "R6a_last_sym" for step in trace))

    def test_r6b_anchor_plus_eq_triplet_avoidance(self) -> None:
        # Classic S . . . .=. -> (4,5) must be MM, forcing 3 = S
        givens = _row0_givens("S.....")
        edges = [{"r": 0, "c": 4, "dir": "h", "kind": "="}]
        _, grid, max_tier, trace = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(max_tier, 2)
        self.assertEqual(grid[4], "M")
        self.assertEqual(grid[5], "M")
        self.assertEqual(grid[3], "S")
        self.assertTrue(any(step["rule"] == "R6b_anchor_eq" for step in trace))

    def test_r7_tier3_1d_line_intersection(self) -> None:
        # M . . .=. . -> pos 1 must be S via 1D line lookahead (not deduced at tier 2)
        givens = _row0_givens("M.....")
        edges = [{"r": 0, "c": 3, "dir": "h", "kind": "="}]
        _, grid_t2, _, _ = tl.solve_human(givens, edges, max_tier=2)
        self.assertEqual(grid_t2[1], ".")

        _, grid_t3, max_tier, trace = tl.solve_human(givens, edges, max_tier=3)
        self.assertEqual(max_tier, 3)
        self.assertEqual(grid_t3[1], "S")
        self.assertTrue(any(step["rule"] == "R7_line1d" for step in trace))

    def test_duplicate_rows_and_columns_are_allowed(self) -> None:
        # LinkedIn Tango allows duplicate rows and columns (unlike Takuzu).
        rows = [
            "SMMSMS",
            "SMMSMS",
            "MSSMSM",
            "MSSMSM",
            "SMSMSM",
            "MSMSMS",
        ]
        # Verify columns are valid too:
        # Wait: build a valid grid explicitly with duplicate rows AND duplicate cols:
        # Repeating a 2-row pattern (SMMSMS / MSSMSM) x3 gives 3S,3M per col and no 3-in-a-row!
        valid_dup_grid = (
            "SMMSMS"
            "MSSMSM"
            "SMMSMS"
            "MSSMSM"
            "SMMSMS"
            "MSSMSM"
        )
        violations = tl.check_board_rules(valid_dup_grid, "." * 36, [])
        self.assertEqual(violations, [])
        self.assertEqual(tl.count_solutions(valid_dup_grid, [], limit=2), 1)

    def test_contradictory_board_returns_unsolved(self) -> None:
        bad_givens = _row0_givens("SSS...")
        solved, _, _, _ = tl.solve_human(bad_givens, [], max_tier=3)
        self.assertFalse(solved)

        bad_edge_givens = _row0_givens("SM....")
        solved2, _, _, _ = tl.solve_human(
            bad_edge_givens, [{"r": 0, "c": 0, "dir": "h", "kind": "="}], max_tier=3
        )
        self.assertFalse(solved2)


class TestTangoSoundnessAndNoBifurcation(unittest.TestCase):
    def test_fuzz_soundness_500_partial_boards(self) -> None:
        """Every deduction made by solve_human(max_tier=3) must agree with ground truth."""
        rng = random.Random(777)
        for _ in range(500):
            sol = tl._generate_solution(rng)
            sol_str = tl._grid_to_str([[c for c in row] for row in sol])
            givens_chars = [
                sol_str[i] if rng.random() < 0.28 else "." for i in range(tl.CELL_COUNT)
            ]
            givens_str = "".join(givens_chars)
            edges = []
            for r in range(6):
                for c in range(5):
                    if rng.random() < 0.22:
                        edges.append(
                            {
                                "r": r,
                                "c": c,
                                "dir": "h",
                                "kind": "=" if sol[r][c] == sol[r][c + 1] else "x",
                            }
                        )
            for r in range(5):
                for c in range(6):
                    if rng.random() < 0.22:
                        edges.append(
                            {
                                "r": r,
                                "c": c,
                                "dir": "v",
                                "kind": "=" if sol[r][c] == sol[r + 1][c] else "x",
                            }
                        )
            solved, out_str, _, _ = tl.solve_human(givens_str, edges, max_tier=3)
            for idx, ch in enumerate(out_str):
                if ch != ".":
                    self.assertEqual(
                        ch,
                        sol_str[idx],
                        f"Unsound deduction at idx={idx}: got {ch}, expected {sol_str[idx]}",
                    )
            if solved:
                self.assertEqual(out_str, sol_str)

    def test_negative_2d_bifurcation_board_is_rejected(self) -> None:
        """Find a board with unique solution (count==1) that requires 2D bifurcation;
        verify solve_human(max_tier=3) refuses to guess and returns solved=False."""
        rng = random.Random(4242)
        found_bifurcation_board = False
        for _ in range(40):
            sol = tl._generate_solution(rng)
            givens: list[list[int | None]] = [row[:] for row in sol]
            h_edges: list[list[str | None]] = [[None] * 5 for _ in range(6)]
            v_edges: list[list[str | None]] = [[None] * 6 for _ in range(5)]
            coords = [(r, c) for r in range(6) for c in range(6)]
            rng.shuffle(coords)
            # Prune strictly by exact uniqueness (allowing 2D bifurcation)
            for r, c in coords:
                saved = givens[r][c]
                givens[r][c] = None
                if tl._count_solutions_internal(givens, h_edges, v_edges, limit=2) != 1:
                    givens[r][c] = saved
            givens_str = tl._grid_to_str(givens)
            solved, _, _, _ = tl.solve_human(givens_str, [], max_tier=3)
            if not solved:
                self.assertEqual(tl.count_solutions(givens_str, [], limit=2), 1)
                found_bifurcation_board = True
                break
        self.assertTrue(
            found_bifurcation_board,
            "Expected to construct a unique puzzle requiring 2D bifurcation",
        )


class TestTangoGenerationAndStress(unittest.TestCase):
    def test_deterministic_seeding_and_fallbacks(self) -> None:
        for diff in ("easy", "medium", "hard"):
            p1, s1 = tl.generate_puzzle(diff, seed=98765)
            p2, s2 = tl.generate_puzzle(diff, seed=98765)
            self.assertEqual(p1, p2)
            self.assertEqual(s1, s2)
            self.assertNotIn("solution", p1)

            for fb_seed in tl._CURATED_FALLBACK_SEEDS[diff]:
                fp, fs = tl.generate_puzzle(diff, seed=fb_seed)
                self.assertEqual(tl.count_solutions(fp["givens"], fp["edges"], limit=2), 1)
                ok, out, _, _ = tl.solve_human(
                    fp["givens"],
                    fp["edges"],
                    max_tier=tl._DIFFICULTY_CONFIGS[diff].max_tier,
                )
                self.assertTrue(ok)
                self.assertEqual(out, fs)

    def test_invalid_difficulty_raises(self) -> None:
        with self.assertRaises(ValueError):
            tl.generate_puzzle("impossible")  # type: ignore[arg-type]

    def test_validation_and_rule_checker(self) -> None:
        puzzle, solution = tl.generate_puzzle("medium", seed=55555)
        givens = puzzle["givens"]
        edges = puzzle["edges"]

        ok, err = tl.validate_submission(solution, givens, solution)
        self.assertTrue(ok)
        self.assertIsNone(err)
        self.assertEqual(tl.check_board_rules(solution, givens, edges), [])

        # Reject wrong length
        ok, err = tl.validate_submission(solution[:-1], givens, solution)
        self.assertFalse(ok)
        self.assertIsNotNone(err)

        # Reject incomplete
        ok, err = tl.validate_submission("." + solution[1:], givens, solution)
        self.assertFalse(ok)
        self.assertIn("incomplete", (err or "").lower())

        # Reject invalid char
        ok, err = tl.validate_submission("X" + solution[1:], givens, solution)
        self.assertFalse(ok)

        # Reject mutated given
        given_idx = next(i for i, ch in enumerate(givens) if ch != ".")
        flipped_given = (
            solution[:given_idx]
            + ("M" if solution[given_idx] == "S" else "S")
            + solution[given_idx + 1 :]
        )
        ok, err = tl.validate_submission(flipped_given, givens, solution)
        self.assertFalse(ok)
        self.assertIn("clue", (err or "").lower())
        self.assertTrue(len(tl.check_board_rules(flipped_given, givens, edges)) >= 1)

        # Reject non-given single-cell flip
        empty_idx = next(i for i, ch in enumerate(givens) if ch == ".")
        flipped_cell = (
            solution[:empty_idx]
            + ("M" if solution[empty_idx] == "S" else "S")
            + solution[empty_idx + 1 :]
        )
        ok, err = tl.validate_submission(flipped_cell, givens, solution)
        self.assertFalse(ok)
        self.assertTrue(len(tl.check_board_rules(flipped_cell, givens, edges)) >= 1)

    def test_stress_500_boards_uniqueness_zero_jumps_and_latency(self) -> None:
        plan: list[tuple[tl.TangoDifficulty, int, int]] = [
            ("easy", 200, 10000),
            ("medium", 200, 20000),
            ("hard", 100, 30000),
        ]
        summary_lines: list[str] = []

        for difficulty, count, base_seed in plan:
            cfg = tl._DIFFICULTY_CONFIGS[difficulty]
            timings_ms: list[float] = []
            given_counts: list[int] = []
            eq_counts: list[int] = []
            x_counts: list[int] = []

            for i in range(count):
                seed = base_seed + i
                t0 = time.perf_counter()
                puzzle, solution = tl.generate_puzzle(difficulty, seed=seed)
                dt_ms = (time.perf_counter() - t0) * 1000.0
                timings_ms.append(dt_ms)

                # Contract structure
                self.assertEqual(puzzle["size"], 6)
                self.assertEqual(puzzle["difficulty"], difficulty)
                self.assertNotIn("solution", puzzle)
                givens = puzzle["givens"]
                edges = puzzle["edges"]
                meta = puzzle["meta"]
                self.assertEqual(len(givens), 36)
                self.assertEqual(len(solution), 36)
                self.assertEqual(meta["seed"], seed)
                self.assertEqual(meta["generator_version"], 1)

                # Valid solution & rules
                self.assertEqual(tl.check_board_rules(solution, givens, edges), [])

                # Zero edges between two givens
                for edge in edges:
                    r, c = edge["r"], edge["c"]
                    idx_a = r * 6 + c
                    idx_b = (r * 6 + c + 1) if edge["dir"] == "h" else ((r + 1) * 6 + c)
                    self.assertFalse(
                        givens[idx_a] != "." and givens[idx_b] != ".",
                        f"Redundant edge between two givens on seed={seed}: {edge}",
                    )

                # Both S and M in givens
                self.assertIn("S", givens)
                self.assertIn("M", givens)

                # 100% solvable by deterministic human-logic solver (0 logic jumps)
                solved, out_str, max_tier_used, trace = tl.solve_human(
                    givens, edges, max_tier=cfg.max_tier
                )
                self.assertTrue(solved, f"Failed human solve on {difficulty} seed={seed}")
                self.assertEqual(out_str, solution)
                self.assertLessEqual(max_tier_used, cfg.max_tier)
                self.assertEqual(meta["max_tier_used"], max_tier_used)
                self.assertEqual(len(trace), 36 - meta["given_count"])

                # Independently proven unique solution
                n_sols = tl.count_solutions(givens, edges, limit=2)
                self.assertEqual(n_sols, 1, f"Non-unique board on {difficulty} seed={seed}")

                given_counts.append(meta["given_count"])
                eq_counts.append(meta["eq_count"])
                x_counts.append(meta["x_count"])

            timings_ms.sort()
            p50 = timings_ms[int(count * 0.50)]
            p95 = timings_ms[int(count * 0.95)]
            mx = timings_ms[-1]
            self.assertLess(p95, 50.0, f"{difficulty} p95 too slow: {p95:.1f}ms")
            self.assertLess(mx, 150.0, f"{difficulty} max too slow: {mx:.1f}ms")
            summary_lines.append(
                f"{difficulty.upper()} (N={count}): p50={p50:.1f}ms p95={p95:.1f}ms max={mx:.1f}ms | "
                f"givens={sum(given_counts)/count:.1f} eq={sum(eq_counts)/count:.1f} x={sum(x_counts)/count:.1f}"
            )

        print("\n[500-BOARD STRESS SUMMARY]\n" + "\n".join(summary_lines))


if __name__ == "__main__":
    unittest.main(verbosity=2)
