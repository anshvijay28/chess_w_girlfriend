import type { Player } from "../api";

export type TangoDifficulty = "easy" | "medium" | "hard";
export type TangoMode = "versus" | "solo";
export type TangoCellValue = "." | "S" | "M";

export type TangoMatchStatus =
  | "waiting"
  | "countdown"
  | "active"
  | "settling"
  | "finished"
  | "abandoned";

export type TangoMatchResult =
  | "p1_win"
  | "p2_win"
  | "draw"
  | "solo_complete"
  | "abandoned"
  | null;

export type TangoEdge = {
  r: number;
  c: number;
  dir: "h" | "v";
  kind: "=" | "x";
};

export type TangoPuzzleMeta = {
  given_count: number;
  eq_count: number;
  x_count: number;
  max_tier_used: number;
  seed: number;
  generator_version: number;
};

export type TangoPuzzle = {
  size: 6;
  difficulty: TangoDifficulty;
  givens: string;
  edges: TangoEdge[];
  meta: TangoPuzzleMeta;
};

export type TangoPlayerState = {
  player: Player;
  ready: boolean;
  online: boolean;
  filled_count: number;
  finished: boolean;
  forfeited: boolean;
  elapsed_ms: number | null;
  timing_source: "client_verified" | "server_clamped" | null;
};

export type TangoMatchState = {
  session_id: string;
  title: string | null;
  mode: TangoMode;
  difficulty: TangoDifficulty;
  status: TangoMatchStatus;
  version: number;
  server_now_ms: number;
  starts_at_ms: number | null;
  settle_at_ms: number | null;
  your_board_fetched_at_ms: number | null;
  you: TangoPlayerState;
  opponent: TangoPlayerState | null;
  winner_id: string | null;
  result: TangoMatchResult;
  margin_ms: number | null;
  rematch_session_id: string | null;
};

export type TangoMatchDetail = TangoMatchState & {
  puzzle: TangoPuzzle | null;
  solution: string | null;
};

export type TangoMatchSummary = {
  session_id: string;
  title: string | null;
  mode: TangoMode;
  difficulty: TangoDifficulty;
  status: TangoMatchStatus;
  created_at: string;
  finished_at: string | null;
  winner_id: string | null;
  winner_slug: string | null;
  result: TangoMatchResult;
  margin_ms: number | null;
  p1_slug: string;
  p1_name: string;
  p1_elapsed_ms: number | null;
  p2_slug: string | null;
  p2_name: string | null;
  p2_elapsed_ms: number | null;
};

export type TangoRevealResponse = {
  revealed: boolean;
  retry_after_ms: number | null;
  server_now_ms: number;
  board_fetched_at_ms: number | null;
  puzzle: TangoPuzzle | null;
  match: TangoMatchState;
};

export type TangoPlayerStatsEntry = {
  player: Player;
  wins: number;
  losses: number;
  draws: number;
  current_streak: number;
  best_streak: number;
  best_time_ms: number | null;
  avg_time_ms: number | null;
  total_solves: number;
};

export type TangoHeadToHeadStats = {
  players: TangoPlayerStatsEntry[];
  total_matches: number;
  draws: number;
  fastest_time_ms: number | null;
  fastest_player_slug: string | null;
  active_match_id: string | null;
  active_match_status: TangoMatchStatus | null;
};

export type CreateTangoMatchOptions = {
  mode?: TangoMode;
  difficulty?: TangoDifficulty;
  title?: string | null;
};
