"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import {
  createTangoRematch,
  forfeitTangoMatch,
  getTangoMatch,
  getTangoMatchState,
  getTangoServerTime,
  reportTangoProgress,
  revealTangoBoard,
  setTangoReady,
  settleTangoMatch,
  submitTangoSolution,
} from "@/lib/tango/api";
import type { TangoMatchDetail } from "@/lib/tango/types";

const PROGRESS_THROTTLE_MS = 1200;

export function useTangoMatch(sessionId: string) {
  const queryClient = useQueryClient();
  const matchQueryKey = useMemo(
    () => ["tango", "match", sessionId] as const,
    [sessionId]
  );

  // Cristian's algorithm clock offset: estServerNowMs() = performance.now() + clockOffsetMs
  const [clockOffsetMs, setClockOffsetMs] = useState<number | null>(null);
  const clockOffsetRef = useRef<number | null>(null);
  const bestRttRef = useRef<number>(Number.POSITIVE_INFINITY);

  // Monotonic performance.now() timestamp when board first painted on this client,
  // scoped by sessionId so navigating directly to a rematch never carries stale state.
  const [boardAnchor, setBoardAnchor] = useState<{
    sessionId: string;
    monoMs: number;
  } | null>(null);

  const boardAnchorMonoMs =
    boardAnchor && boardAnchor.sessionId === sessionId
      ? boardAnchor.monoMs
      : null;

  // Track latest version and single-flight guards
  const versionRef = useRef<number | undefined>(undefined);
  const revealInFlightRef = useRef(false);
  const settleCalledRef = useRef(false);
  const revealAttemptedForActiveRef = useRef(false);

  // 1. Reset refs & sync server clock via 3-sample burst whenever sessionId changes
  useEffect(() => {
    let cancelled = false;
    versionRef.current = undefined;
    revealInFlightRef.current = false;
    settleCalledRef.current = false;
    revealAttemptedForActiveRef.current = false;
    bestRttRef.current = Number.POSITIVE_INFINITY;

    async function syncClock() {
      for (let i = 0; i < 3; i++) {
        if (cancelled) return;
        try {
          const sample = await getTangoServerTime();
          if (cancelled) return;
          if (sample.rtt_ms < bestRttRef.current) {
            bestRttRef.current = sample.rtt_ms;
            const offset =
              sample.server_now_ms + sample.rtt_ms / 2 - sample.client_t1_ms;
            clockOffsetRef.current = offset;
            setClockOffsetMs(offset);
          }
        } catch {
          // ignore transient time sync failures
        }
        if (i < 2) {
          await new Promise((r) => window.setTimeout(r, 150));
        }
      }
    }

    void syncClock();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const estServerNowMs = useCallback((): number => {
    if (clockOffsetRef.current != null) {
      return performance.now() + clockOffsetRef.current;
    }
    return Date.now();
  }, []);

  // 2. Primary Match Detail query
  const query = useQuery({
    queryKey: matchQueryKey,
    queryFn: () => getTangoMatch(sessionId),
    enabled: Boolean(sessionId),
    staleTime: 0,
    refetchOnWindowFocus: true,
  });

  const match = query.data;
  const matchStatus = match?.status ?? null;
  const matchMode = match?.mode ?? null;
  const hasPuzzle = Boolean(match?.puzzle);
  const startsAtMs = match?.starts_at_ms ?? null;
  const settleAtMs = match?.settle_at_ms ?? null;
  const yourBoardFetchedAtMs = match?.your_board_fetched_at_ms ?? null;
  const youFinished = Boolean(match?.you.finished);
  const youForfeited = Boolean(match?.you.forfeited);

  useEffect(() => {
    if (match) {
      versionRef.current = match.version;
    }
  }, [match]);

  // Recover monotonic anchor on page reload, late join, or runner-up continuation
  useEffect(() => {
    if (boardAnchorMonoMs != null) return;
    const isPlayableStatus =
      matchStatus === "active" ||
      matchStatus === "settling" ||
      matchStatus === "finished";
    if (!hasPuzzle || !isPlayableStatus || youFinished || youForfeited) return;

    // Wait for /reveal to stamp your_board_fetched_at_ms when joining an active Versus match
    const waitingForVersusStamp =
      matchMode === "versus" &&
      matchStatus === "active" &&
      yourBoardFetchedAtMs == null &&
      !revealAttemptedForActiveRef.current;
    if (waitingForVersusStamp) return;

    const serverStartMs = yourBoardFetchedAtMs ?? startsAtMs;
    if (serverStartMs != null && clockOffsetMs != null) {
      const recovered = serverStartMs - clockOffsetMs;
      const frame = window.requestAnimationFrame(() => {
        setBoardAnchor({ sessionId, monoMs: recovered });
      });
      return () => window.cancelAnimationFrame(frame);
    }

    if (matchMode === "solo" && yourBoardFetchedAtMs == null) {
      const frame = window.requestAnimationFrame(() => {
        setBoardAnchor({ sessionId, monoMs: performance.now() });
      });
      return () => window.cancelAnimationFrame(frame);
    }
  }, [
    sessionId,
    boardAnchorMonoMs,
    hasPuzzle,
    matchStatus,
    matchMode,
    yourBoardFetchedAtMs,
    startsAtMs,
    youFinished,
    youForfeited,
    clockOffsetMs,
  ]);

  // 3. Adaptive lightweight /state polling with version/ETag 304 check
  useEffect(() => {
    if (!sessionId || !matchStatus) return;

    let intervalMs: number | null = null;
    if (matchStatus === "waiting") intervalMs = 1000;
    else if (matchStatus === "countdown") intervalMs = null; // local countdown runs off starts_at_ms
    else if (matchStatus === "active") intervalMs = 1500;
    else if (matchStatus === "settling") intervalMs = 500;
    else if (matchStatus === "finished") {
      // Keep light polling while opponent is still solving or rematch might be created
      intervalMs = 2500;
    }

    if (intervalMs == null) return;

    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const nextState = await getTangoMatchState(
          sessionId,
          versionRef.current
        );
        if (cancelled || !nextState) return;
        versionRef.current = nextState.version;

        let needsFullDetail = false;
        queryClient.setQueryData<TangoMatchDetail>(matchQueryKey, (prev) => {
          if (!prev) {
            needsFullDetail = true;
            return prev;
          }
          if (
            nextState.status === "active" &&
            !prev.puzzle &&
            nextState.your_board_fetched_at_ms != null
          ) {
            needsFullDetail = true;
          }
          if (
            (nextState.status === "finished" ||
              nextState.status === "abandoned" ||
              nextState.you.forfeited ||
              nextState.you.finished) &&
            !prev.solution
          ) {
            needsFullDetail = true;
          }
          return {
            ...prev,
            ...nextState,
          };
        });

        if (needsFullDetail) {
          const full = await getTangoMatch(sessionId);
          if (!cancelled) {
            queryClient.setQueryData(matchQueryKey, full);
          }
        }
      } catch {
        // ignore transient poll failures
      }
    };

    const id = window.setInterval(() => {
      void poll();
    }, intervalMs);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [sessionId, matchStatus, queryClient, matchQueryKey]);

  // 4. Atomic reveal at T = 0, or stamp board_fetched_at if joining an active Versus match
  useEffect(() => {
    if (!sessionId || !matchStatus) return;
    const needsLateVersusStamp =
      matchMode === "versus" &&
      matchStatus === "active" &&
      yourBoardFetchedAtMs == null &&
      !youFinished &&
      !youForfeited &&
      !revealAttemptedForActiveRef.current;

    const shouldReveal =
      (matchStatus === "countdown" && startsAtMs != null) ||
      (matchStatus === "active" && !hasPuzzle) ||
      needsLateVersusStamp;

    if (!shouldReveal) return;

    let cancelled = false;
    let timerId: number | null = null;
    const wasAlreadyLoaded = hasPuzzle;

    const triggerReveal = async () => {
      if (cancelled || revealInFlightRef.current) return;
      revealInFlightRef.current = true;
      if (matchStatus === "active") {
        revealAttemptedForActiveRef.current = true;
      }
      try {
        const res = await revealTangoBoard(sessionId);
        if (cancelled) return;

        if (!res.revealed || !res.puzzle) {
          const retryMs = Math.max(25, (res.retry_after_ms ?? 50) + 15);
          revealInFlightRef.current = false;
          timerId = window.setTimeout(() => {
            void triggerReveal();
          }, retryMs);
          return;
        }

        versionRef.current = res.match.version;
        queryClient.setQueryData<TangoMatchDetail>(matchQueryKey, (prev) => ({
          ...(prev ?? ({} as TangoMatchDetail)),
          ...res.match,
          puzzle: res.puzzle,
          solution: prev?.solution ?? null,
        }));

        // Stamp exact paint monotonic timestamp (or align with server board_fetched_at if joined late)
        window.requestAnimationFrame(() => {
          if (cancelled) return;
          const fetchedAt = res.board_fetched_at_ms;
          const monoMs =
            wasAlreadyLoaded &&
            fetchedAt != null &&
            clockOffsetRef.current != null
              ? fetchedAt - clockOffsetRef.current
              : performance.now();
          setBoardAnchor({ sessionId, monoMs });
        });
      } catch (err) {
        if (cancelled) return;
        // Stop retrying immediately on 4xx (e.g. match abandoned during countdown) and resync state
        if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
          void queryClient.invalidateQueries({ queryKey: matchQueryKey });
          return;
        }
        timerId = window.setTimeout(() => {
          void triggerReveal();
        }, 400);
      } finally {
        revealInFlightRef.current = false;
      }
    };

    if (matchStatus === "active") {
      void triggerReveal();
    } else if (startsAtMs != null) {
      const delay = Math.max(0, startsAtMs - estServerNowMs() + 15);
      timerId = window.setTimeout(() => {
        void triggerReveal();
      }, delay);
    }

    return () => {
      cancelled = true;
      if (timerId != null) window.clearTimeout(timerId);
    };
  }, [
    sessionId,
    matchStatus,
    matchMode,
    startsAtMs,
    hasPuzzle,
    yourBoardFetchedAtMs,
    youFinished,
    youForfeited,
    estServerNowMs,
    queryClient,
    matchQueryKey,
  ]);

  // 5. Auto-trigger idempotent POST /settle when settling window expires
  useEffect(() => {
    if (!sessionId || !matchStatus) return;
    if (matchStatus !== "settling" || settleAtMs == null) {
      settleCalledRef.current = false;
      return;
    }

    let cancelled = false;
    const delay = Math.max(0, settleAtMs - estServerNowMs() + 60);
    const id = window.setTimeout(async () => {
      if (cancelled || settleCalledRef.current) return;
      settleCalledRef.current = true;
      try {
        const settled = await settleTangoMatch(sessionId);
        if (!cancelled) {
          queryClient.setQueryData(matchQueryKey, settled);
          void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
          void queryClient.invalidateQueries({ queryKey: ["tango", "stats"] });
        }
      } catch {
        settleCalledRef.current = false;
      }
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(id);
    };
  }, [
    sessionId,
    matchStatus,
    settleAtMs,
    estServerNowMs,
    queryClient,
    matchQueryKey,
  ]);

  // 6. Throttled progress reporter (filled_count only, never cell values)
  const lastProgressSentAtRef = useRef(0);
  const pendingProgressRef = useRef<number | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current != null) {
        window.clearTimeout(progressTimerRef.current);
      }
    };
  }, [sessionId]);

  const reportProgress = useCallback(
    (filledCount: number) => {
      if (
        !match ||
        match.mode !== "versus" ||
        (match.status !== "active" && match.status !== "settling") ||
        match.you.finished ||
        match.you.forfeited
      ) {
        return;
      }

      const now = performance.now();
      const elapsedSinceLast = now - lastProgressSentAtRef.current;

      const send = (count: number) => {
        lastProgressSentAtRef.current = performance.now();
        pendingProgressRef.current = null;
        void reportTangoProgress(sessionId, count).catch(() => {
          // progress ping is best-effort
        });
      };

      if (elapsedSinceLast >= PROGRESS_THROTTLE_MS) {
        if (progressTimerRef.current != null) {
          window.clearTimeout(progressTimerRef.current);
          progressTimerRef.current = null;
        }
        send(filledCount);
      } else {
        pendingProgressRef.current = filledCount;
        if (progressTimerRef.current == null) {
          progressTimerRef.current = window.setTimeout(() => {
            progressTimerRef.current = null;
            if (pendingProgressRef.current != null) {
              send(pendingProgressRef.current);
            }
          }, PROGRESS_THROTTLE_MS - elapsedSinceLast);
        }
      }
    },
    [sessionId, match]
  );

  // 7. Mutations
  const readyMutation = useMutation({
    mutationFn: (ready: boolean) => setTangoReady(sessionId, ready),
    onSuccess: (updated) => {
      queryClient.setQueryData(matchQueryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
    },
  });

  const submitMutation = useMutation({
    mutationFn: ({
      grid,
      clientElapsedMs,
    }: {
      grid: string;
      clientElapsedMs: number | null;
    }) => submitTangoSolution(sessionId, grid, clientElapsedMs),
    onSuccess: (updated) => {
      queryClient.setQueryData(matchQueryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
      void queryClient.invalidateQueries({ queryKey: ["tango", "stats"] });
    },
  });

  const forfeitMutation = useMutation({
    mutationFn: () => forfeitTangoMatch(sessionId),
    onSuccess: (updated) => {
      queryClient.setQueryData(matchQueryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
      void queryClient.invalidateQueries({ queryKey: ["tango", "stats"] });
    },
  });

  const rematchMutation = useMutation({
    mutationFn: () => createTangoRematch(sessionId),
    onSuccess: (res) => {
      queryClient.setQueryData<TangoMatchDetail>(matchQueryKey, (prev) =>
        prev ? { ...prev, rematch_session_id: res.rematch_session_id } : prev
      );
      void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
    },
  });

  return {
    match,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    estServerNowMs,
    clockSynced: clockOffsetMs !== null,
    boardAnchorMonoMs,
    reportProgress,
    setReady: readyMutation.mutateAsync,
    submitSolution: submitMutation.mutateAsync,
    forfeit: forfeitMutation.mutateAsync,
    createRematch: rematchMutation.mutateAsync,
    isUpdatingReady: readyMutation.isPending,
    isSubmitting: submitMutation.isPending,
    isForfeiting: forfeitMutation.isPending,
    isCreatingRematch: rematchMutation.isPending,
  };
}
