import { API_URL, ApiError, getTabSessionToken, request } from "../api";
import type {
  CreateTangoMatchOptions,
  TangoHeadToHeadStats,
  TangoMatchDetail,
  TangoMatchState,
  TangoMatchSummary,
  TangoRevealResponse,
} from "./types";

export async function getTangoServerTime(): Promise<{
  server_now_ms: number;
  rtt_ms: number;
  client_t1_ms: number;
}> {
  const t0 = performance.now();
  const response = await fetch(`${API_URL}/api/tango/time`, {
    method: "GET",
    cache: "no-store",
  });
  const t1 = performance.now();
  if (!response.ok) {
    throw new ApiError("Could not sync server time", response.status);
  }
  const body = (await response.json()) as { server_now_ms: number };
  return {
    server_now_ms: body.server_now_ms,
    rtt_ms: Math.max(0, t1 - t0),
    client_t1_ms: t1,
  };
}

export async function listTangoMatches(): Promise<TangoMatchSummary[]> {
  return request("/api/tango/matches");
}

export async function createTangoMatch(
  options?: CreateTangoMatchOptions
): Promise<TangoMatchDetail> {
  return request("/api/tango/matches", {
    method: "POST",
    body: JSON.stringify({
      mode: options?.mode ?? "versus",
      difficulty: options?.difficulty ?? "medium",
      title: options?.title?.trim() || null,
    }),
  });
}

export async function getTangoMatch(sessionId: string): Promise<TangoMatchDetail> {
  return request(`/api/tango/matches/${sessionId}`);
}

/**
 * Polls lightweight match state with version/ETag conditional check.
 * Returns null on 304 Not Modified so callers avoid unnecessary cache writes.
 */
export async function getTangoMatchState(
  sessionId: string,
  sinceVersion?: number
): Promise<TangoMatchState | null> {
  const tabToken = getTabSessionToken();
  const headers: Record<string, string> = {};
  if (tabToken) {
    headers.Authorization = `Bearer ${tabToken}`;
  }
  if (sinceVersion !== undefined) {
    headers["If-None-Match"] = `"v${sinceVersion}"`;
  }

  const qs = sinceVersion !== undefined ? `?since_version=${sinceVersion}` : "";
  const response = await fetch(
    `${API_URL}/api/tango/matches/${sessionId}/state${qs}`,
    {
      method: "GET",
      credentials: "include",
      cache: "no-store",
      headers,
    }
  );

  if (response.status === 304) {
    return null;
  }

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

  return (await response.json()) as TangoMatchState;
}

export async function setTangoReady(
  sessionId: string,
  ready: boolean
): Promise<TangoMatchDetail> {
  return request(`/api/tango/matches/${sessionId}/ready`, {
    method: "POST",
    body: JSON.stringify({ ready }),
  });
}

export async function revealTangoBoard(
  sessionId: string
): Promise<TangoRevealResponse> {
  return request(`/api/tango/matches/${sessionId}/reveal`, {
    method: "POST",
  });
}

export async function reportTangoProgress(
  sessionId: string,
  filledCount: number
): Promise<void> {
  await request(`/api/tango/matches/${sessionId}/progress`, {
    method: "POST",
    body: JSON.stringify({ filled_count: filledCount }),
  });
}

export async function submitTangoSolution(
  sessionId: string,
  grid: string,
  clientElapsedMs: number | null
): Promise<TangoMatchDetail> {
  return request(`/api/tango/matches/${sessionId}/submit`, {
    method: "POST",
    body: JSON.stringify({
      grid,
      client_elapsed_ms: clientElapsedMs,
    }),
  });
}

export async function settleTangoMatch(
  sessionId: string
): Promise<TangoMatchDetail> {
  return request(`/api/tango/matches/${sessionId}/settle`, {
    method: "POST",
  });
}

export async function forfeitTangoMatch(
  sessionId: string
): Promise<TangoMatchDetail> {
  return request(`/api/tango/matches/${sessionId}/forfeit`, {
    method: "POST",
  });
}

export async function createTangoRematch(
  sessionId: string
): Promise<{ rematch_session_id: string }> {
  return request(`/api/tango/matches/${sessionId}/rematch`, {
    method: "POST",
  });
}

export async function getTangoStats(): Promise<TangoHeadToHeadStats> {
  return request("/api/tango/stats");
}
