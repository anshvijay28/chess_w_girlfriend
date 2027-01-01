const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TAB_SESSION_TOKEN_KEY = "cwg_tab_session_token";

function getTabSessionToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(TAB_SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setTabSessionToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(TAB_SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(TAB_SESSION_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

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

export type TimeControlPreset = "none" | "10+0" | "5+0" | "3+0" | "3+2" | "10+5";
export type ColorChoice = "w" | "b" | "auto";

export type CreateGameOptions = {
  title?: string;
  color?: ColorChoice;
  time_control?: TimeControlPreset;
  starting_fen?: string;
  is_chess960?: boolean;
};

export type ChessGameSummary = {
  session_id: string;
  title?: string | null;
  status: string;
  white_player: Player;
  black_player: Player;
  turn: string;
  move_count: number;
  winner_id?: string | null;
  result?: string | null;
  is_chess960?: boolean;
  has_custom_setup?: boolean;
  time_control?: string | null;
  initial_time_ms?: number | null;
  increment_ms?: number | null;
  white_time_ms?: number | null;
  black_time_ms?: number | null;
  turn_started_at?: string | null;
  clock_paused?: boolean;
  clock_paused_by?: Player | null;
  created_at: string;
  updated_at: string;
};

export type ChessGameDetail = ChessGameSummary & {
  starting_fen: string;
  fen: string;
  pgn: string;
  moves: ChessMoveRecord[];
  is_game_over: boolean;
  is_your_turn: boolean;
  your_color: string | null;
  is_creator?: boolean;
  server_now?: string | null;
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

export type DevNoteCategory = "reminder" | "idea" | "bug" | "note";

export type DevNote = {
  id: string;
  content: string;
  category: DevNoteCategory;
  author_slug: "ansh" | "anisha";
  done: boolean;
  created_at: string;
  updated_at: string;
};

export type ReadArticle = {
  id: string;
  url: string;
  title: string;
  author?: string | null;
  source_name: string;
  published_at?: string | null;
  excerpt?: string | null;
  image_url?: string | null;
  read_time_mins?: number | null;
  matched_topics: string[];
};

export type DailyReadPlayerResponse = {
  player: Player;
  is_read: boolean;
  read_at?: string | null;
  rating?: -1 | 0 | 1 | null;
};

export type DailyReadBackupPick = {
  article: ReadArticle;
  why_picked?: string | null;
  discussion_prompts: string[];
};

export type DailyReadDetail = {
  id: string;
  read_date: string;
  article: ReadArticle;
  why_picked?: string | null;
  discussion_prompts: string[];
  daily_picks: DailyReadBackupPick[];
  active_pick_index: number;
  backup_picks: DailyReadBackupPick[];
  swapped_count: number;
  swaps_remaining: number;
  can_swap: boolean;
  swap_locked_reason?: string | null;
  your_response: DailyReadPlayerResponse;
  partner_response: DailyReadPlayerResponse;
  both_read: boolean;
  streak: number;
  timezone: string;
};

export type DailyReadArchiveItem = {
  id: string;
  read_date: string;
  article: ReadArticle;
  why_picked?: string | null;
  discussion_prompts: string[];
  your_response: DailyReadPlayerResponse;
  partner_response: DailyReadPlayerResponse;
  both_read: boolean;
};

class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const tabToken = getTabSessionToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (tabToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${tabToken}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    if (response.status === 401 && tabToken) {
      setTabSessionToken(null);
    }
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

type LoginResponse = Player & { session_token: string };

export async function login(player: "ansh" | "anisha", password: string): Promise<Player> {
  const data = await request<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ player, password }),
  });
  setTabSessionToken(data.session_token);
  return {
    id: data.id,
    slug: data.slug,
    display_name: data.display_name,
  };
}

export async function logout(): Promise<void> {
  setTabSessionToken(null);
  await request("/api/auth/logout", { method: "POST" });
}

export async function getMe(): Promise<Player> {
  return request("/api/auth/me");
}

export async function listChessGames(): Promise<ChessGameSummary[]> {
  return request("/api/chess/games");
}

export async function createChessGame(
  options?: CreateGameOptions
): Promise<ChessGameDetail> {
  return request("/api/chess/games", {
    method: "POST",
    body: JSON.stringify({
      title: options?.title?.trim() || undefined,
      color: options?.color ?? "auto",
      time_control: options?.time_control ?? "none",
      starting_fen: options?.starting_fen,
      is_chess960: options?.is_chess960 ?? false,
    }),
  });
}

export async function updateChessGameSetup(
  sessionId: string,
  startingFen: string,
  isChess960: boolean
): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/setup`, {
    method: "PATCH",
    body: JSON.stringify({
      starting_fen: startingFen,
      is_chess960: isChess960,
    }),
  });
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

export async function pauseChessClock(sessionId: string): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/pause`, { method: "POST" });
}

export async function resumeChessClock(sessionId: string): Promise<ChessGameDetail> {
  return request(`/api/chess/games/${sessionId}/resume`, { method: "POST" });
}

export async function getStats(): Promise<HeadToHeadStats> {
  return request("/api/stats");
}

export async function listDevNotes(): Promise<DevNote[]> {
  return request("/api/dev-notes");
}

export async function listSentDevNotes(): Promise<DevNote[]> {
  return request("/api/dev-notes/sent");
}

export async function sendDevNoteFromAnisha(
  content: string,
  category: DevNoteCategory = "idea"
): Promise<DevNote> {
  return request("/api/dev-notes/from-anisha", {
    method: "POST",
    body: JSON.stringify({ content, category }),
  });
}

export async function createDevNote(
  content: string,
  category: DevNoteCategory = "reminder"
): Promise<DevNote> {
  return request("/api/dev-notes", {
    method: "POST",
    body: JSON.stringify({ content, category }),
  });
}

export async function updateDevNote(
  noteId: string,
  patch: { content?: string; category?: DevNoteCategory; done?: boolean }
): Promise<DevNote> {
  return request(`/api/dev-notes/${noteId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function deleteDevNote(noteId: string): Promise<void> {
  await request(`/api/dev-notes/${noteId}`, { method: "DELETE" });
}

export async function getTodayRead(): Promise<DailyReadDetail> {
  return request("/api/reads/today");
}

export async function toggleDailyRead(
  dailyReadId: string,
  isRead?: boolean
): Promise<DailyReadDetail> {
  return request(`/api/reads/${dailyReadId}/read`, {
    method: "POST",
    body: JSON.stringify(isRead === undefined ? {} : { is_read: isRead }),
  });
}

export async function saveDailyReadRating(
  dailyReadId: string,
  rating: -1 | 0 | 1
): Promise<DailyReadDetail> {
  return request(`/api/reads/${dailyReadId}/response`, {
    method: "PUT",
    body: JSON.stringify({ rating }),
  });
}

export async function swapTodayRead(): Promise<DailyReadDetail> {
  return request("/api/reads/today/swap", { method: "POST" });
}

export async function selectTodayReadPick(index: number): Promise<DailyReadDetail> {
  return request("/api/reads/today/pick", {
    method: "POST",
    body: JSON.stringify({ index }),
  });
}

export async function listReadArchive(
  limit: number = 30,
  offset: number = 0
): Promise<DailyReadArchiveItem[]> {
  return request(`/api/reads/archive?limit=${limit}&offset=${offset}`);
}

export { API_URL, ApiError, getTabSessionToken, request };
