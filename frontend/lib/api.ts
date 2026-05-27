const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export type Player = {
  id: string;
  slug: string;
  display_name: string;
};

export type ChessMoveRecord = {
  id: string;
  move_number: number;
  player_id: string;
  player_slug: string;
  player_name: string;
  san: string;
  fen_after: string;
  created_at: string;
};

export type ChessGameSummary = {
  session_id: string;
  status: string;
  white_player: Player;
  black_player: Player;
  turn: string;
  move_count: number;
  winner_id?: string | null;
  result?: string | null;
  created_at: string;
  updated_at: string;
};

export type ChessGameDetail = ChessGameSummary & {
  fen: string;
  pgn: string;
  moves: ChessMoveRecord[];
  is_game_over: boolean;
  is_your_turn: boolean;
  your_color: string | null;
};

export type PlayerStats = {
  player: Player;
  wins: number;
  losses: number;
  draws: number;
  current_streak: number;
  best_streak: number;
  total_moves: number;
  takebacks_used: number;
  extras: Record<string, unknown>;
};

export type HeadToHeadStats = {
  total_games: number;
  ansh_wins: number;
  anisha_wins: number;
  draws: number;
  total_moves: number;
  total_takebacks: number;
  headline: string;
  ansh: PlayerStats | null;
  anisha: PlayerStats | null;
};

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    let detail = "Request failed";
    try {
      const body = await response.json();
      detail = body.detail || detail;
    } catch {
      // ignore
    }
    throw new ApiError(detail, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function login(player: "ansh" | "anisha", password: string): Promise<Player> {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ player, password }),
  });
}

export async function logout(): Promise<void> {
  await request("/api/auth/logout", { method: "POST" });
}

export async function getMe(): Promise<Player> {
  return request("/api/auth/me");
}

export async function listChessGames(): Promise<ChessGameSummary[]> {
  return request("/api/chess/games");
}

export async function createChessGame(): Promise<ChessGameDetail> {
  return request("/api/chess/games", { method: "POST" });
}

export async function getChessGame(sessionId: string): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}`);
}

export async function makeChessMove(
  sessionId: string,
  fromSquare: string,
  toSquare: string,
  promotion?: string
): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/move`, {
    method: "POST",
    body: JSON.stringify({
      from_square: fromSquare,
      to_square: toSquare,
      promotion,
    }),
  });
}

export async function undoChessMove(sessionId: string): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/undo`, { method: "POST" });
}

export async function resignChessGame(sessionId: string): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/resign`, { method: "POST" });
}

export async function getStats(): Promise<HeadToHeadStats> {
  return request("/api/stats");
}

export { ApiError };
