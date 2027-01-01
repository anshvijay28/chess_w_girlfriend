"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError } from "@/lib/api";
import { parseGridString, serializeGrid } from "@/lib/tango/validator";
import AppShell from "../../components/AppShell";
import AuthGuard from "../../components/AuthGuard";
import { useAuth } from "../../hooks/useAuth";
import { useRaceTimer } from "../../hooks/useRaceTimer";
import { useSettings } from "../../hooks/useSettings";
import { useTangoBoardState } from "../../hooks/useTangoBoardState";
import { useTangoMatch } from "../../hooks/useTangoMatch";
import TangoBoard from "../components/TangoBoard";
import TangoControls from "../components/TangoControls";
import TangoCountdown from "../components/TangoCountdown";
import TangoRaceHud from "../components/TangoRaceHud";
import TangoResultBanner from "../components/TangoResultBanner";
import TangoRulesModal from "../components/TangoRulesModal";
import TangoWaitingRoom from "../components/TangoWaitingRoom";

function TangoMatchRoom({ matchId }: { matchId: string }) {
  const router = useRouter();
  const { player } = useAuth();
  const { tangoSettings } = useSettings();
  const {
    match,
    isLoading,
    error,
    estServerNowMs,
    boardAnchorMonoMs,
    reportProgress,
    setReady,
    submitSolution,
    forfeit,
    createRematch,
    isUpdatingReady,
    isSubmitting,
    isForfeiting,
    isCreatingRematch,
  } = useTangoMatch(matchId);

  const [showRules, setShowRules] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [canRetrySubmit, setCanRetrySubmit] = useState(false);
  const [viewingSolution, setViewingSolution] = useState(false);
  const [showGoFlash, setShowGoFlash] = useState(false);

  // Brief non-blocking "Go" flash when the live board first paints
  useEffect(() => {
    if (boardAnchorMonoMs == null) return;
    if (
      match?.status !== "active" ||
      match.you.finished ||
      match.you.forfeited
    ) {
      return;
    }
    const showId = window.requestAnimationFrame(() => setShowGoFlash(true));
    const hideId = window.setTimeout(() => setShowGoFlash(false), 1200);
    return () => {
      window.cancelAnimationFrame(showId);
      window.clearTimeout(hideId);
    };
  }, [
    boardAnchorMonoMs,
    match?.status,
    match?.you.finished,
    match?.you.forfeited,
  ]);

  const youCanEditBoard = Boolean(
    match &&
      match.puzzle &&
      (match.status === "active" ||
        match.status === "settling" ||
        match.status === "finished") &&
      !match.you.finished &&
      !match.you.forfeited &&
      !viewingSolution
  );

  const isTimerRunning = Boolean(
    match &&
      match.puzzle &&
      (match.status === "active" ||
        match.status === "settling" ||
        match.status === "finished") &&
      !match.you.finished &&
      !match.you.forfeited
  );

  const { displayRef, getElapsedMs } = useRaceTimer({
    isRunning: isTimerRunning,
    anchorMonoMs: boardAnchorMonoMs,
    fixedElapsedMs: match?.you.elapsed_ms ?? null,
  });

  const submitBoardGrid = useCallback(
    async (gridString: string) => {
      setSubmitError(null);
      setCanRetrySubmit(false);
      const clientElapsedMs = getElapsedMs();
      try {
        await submitSolution({ grid: gridString, clientElapsedMs });
      } catch (err) {
        if (err instanceof ApiError) {
          setSubmitError(err.message);
          setCanRetrySubmit(err.status >= 500);
        } else {
          setSubmitError("Connection error while submitting. Tap retry.");
          setCanRetrySubmit(true);
        }
        throw err;
      }
    },
    [getElapsedMs, submitSolution]
  );

  const {
    cells,
    givenMask,
    validation,
    rawValidation,
    canUndo,
    canClear,
    cycleCell,
    setCellValue,
    undo,
    clearEditable,
    resetAutoSubmitGuard,
  } = useTangoBoardState({
    matchId,
    playerSlug: player?.slug,
    puzzle: match?.puzzle ?? null,
    locked: !youCanEditBoard || isSubmitting,
    settings: tangoSettings,
    onComplete: (gridString) => {
      void submitBoardGrid(gridString).catch(() => {
        resetAutoSubmitGuard();
      });
    },
    onFilledCountChange: (count) => {
      setSubmitError(null);
      setCanRetrySubmit(false);
      resetAutoSubmitGuard();
      reportProgress(count);
    },
  });

  // Global Cmd/Ctrl+Z undo shortcut during active play
  useEffect(() => {
    if (!youCanEditBoard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "z" &&
        !e.shiftKey
      ) {
        e.preventDefault();
        undo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [youCanEditBoard, undo]);

  // Solution display & diff highlighting when viewing revealed solution
  const rawSolution = match?.solution ?? null;
  const solutionCells = useMemo(() => {
    if (!rawSolution) return null;
    return parseGridString(rawSolution);
  }, [rawSolution]);

  const effectiveViewingSolution = Boolean(
    viewingSolution && solutionCells && match?.you.forfeited
  );

  const diffCells = useMemo(() => {
    if (!effectiveViewingSolution || !solutionCells) return undefined;
    const diffs = new Set<number>();
    for (let i = 0; i < 36; i++) {
      if (!givenMask[i] && cells[i] !== solutionCells[i]) {
        diffs.add(i);
      }
    }
    return diffs;
  }, [effectiveViewingSolution, solutionCells, givenMask, cells]);

  const displayCells =
    effectiveViewingSolution && solutionCells ? solutionCells : cells;

  async function handleForfeit() {
    setSubmitError(null);
    setCanRetrySubmit(false);
    try {
      await forfeit();
      setViewingSolution(true);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not reveal solution."
      );
    }
  }

  async function handleRematch() {
    setSubmitError(null);
    try {
      const res = await createRematch();
      router.push(`/tango/${res.rematch_session_id}`);
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? err.message : "Could not start rematch."
      );
    }
  }

  function handleBack() {
    if (
      match &&
      (match.status === "active" || match.status === "countdown") &&
      !match.you.finished &&
      !match.you.forfeited
    ) {
      if (
        !window.confirm(
          "Leave active Tango race? Your timer will keep running."
        )
      ) {
        return;
      }
    }
    router.push("/tango");
  }

  const opponentFinishedFirst = Boolean(
    match &&
      match.status === "finished" &&
      !match.you.finished &&
      !match.you.forfeited
  );

  return (
    <AuthGuard>
      <AppShell title="Tango" compact>
        {isLoading && (
          <div className="mx-auto w-full max-w-[440px] space-y-3">
            <div className="skeleton h-16 w-full" />
            <div className="skeleton aspect-square w-full" />
            <div className="skeleton h-12 w-full" />
          </div>
        )}

        {!isLoading && error && (
          <div className="surface-card mx-auto max-w-md space-y-3 p-6 text-center">
            <p className="text-sm font-semibold text-[var(--fg)]">
              Match not found
            </p>
            <p className="text-xs text-[var(--fg-muted)]">
              {error instanceof Error
                ? error.message
                : "Could not load this Tango match."}
            </p>
            <Link href="/tango" className="btn-primary">
              Back to Tango
            </Link>
          </div>
        )}

        {match && match.status === "waiting" && (
          <TangoWaitingRoom
            match={match}
            isUpdatingReady={isUpdatingReady}
            onSetReady={async (ready) => {
              await setReady(ready);
            }}
          />
        )}

        {match && match.status !== "waiting" && (
          <div className="mx-auto flex w-full max-w-[min(100vw-1.5rem,440px,calc(100dvh-14.5rem))] flex-col items-center gap-2.5">
            <TangoRaceHud
              match={match}
              timerRef={displayRef}
              localFilledCount={rawValidation.filledCount}
              showGoFlash={showGoFlash}
              onBack={handleBack}
              onOpenRules={() => setShowRules(true)}
              onForfeit={() => {
                if (
                  match.status === "finished" ||
                  window.confirm("Give up and reveal the solution?")
                ) {
                  void handleForfeit();
                }
              }}
              canForfeit={youCanEditBoard && !opponentFinishedFirst}
              isForfeiting={isForfeiting}
            />

            <TangoResultBanner
              match={match}
              viewingSolution={effectiveViewingSolution}
              onToggleSolution={(show) => setViewingSolution(show)}
              onRematch={() => void handleRematch()}
              isCreatingRematch={isCreatingRematch}
              onRevealSolution={
                opponentFinishedFirst ? () => void handleForfeit() : undefined
              }
              isForfeiting={isForfeiting}
            />

            {match.status === "countdown" || !match.puzzle ? (
              <TangoCountdown
                startsAtMs={match.starts_at_ms}
                estServerNowMs={estServerNowMs}
              />
            ) : (
              <TangoBoard
                cells={displayCells}
                givenMask={givenMask}
                edges={match.puzzle.edges}
                violatedCells={
                  effectiveViewingSolution
                    ? new Set<number>()
                    : validation.violatedCells
                }
                violatedEdges={
                  effectiveViewingSolution
                    ? new Set<string>()
                    : validation.violatedEdges
                }
                diffCells={diffCells}
                disabled={!youCanEditBoard || isSubmitting}
                onTapCell={cycleCell}
                onDirectSetCell={setCellValue}
              />
            )}

            {youCanEditBoard && (
              <TangoControls
                errorMessage={validation.primaryMessage}
                submitError={submitError}
                canRetrySubmit={canRetrySubmit && rawValidation.isComplete}
                isSubmitting={isSubmitting}
                canUndo={canUndo}
                canClear={canClear}
                showRevealSolution={opponentFinishedFirst}
                isForfeiting={isForfeiting}
                onUndo={undo}
                onClear={clearEditable}
                onOpenRules={() => setShowRules(true)}
                onRevealSolution={() => void handleForfeit()}
                onRetrySubmit={() => {
                  void submitBoardGrid(serializeGrid(cells)).catch(() => {
                    resetAutoSubmitGuard();
                  });
                }}
              />
            )}
          </div>
        )}

        <TangoRulesModal open={showRules} onClose={() => setShowRules(false)} />
      </AppShell>
    </AuthGuard>
  );
}

export default function TangoMatchPage() {
  const params = useParams<{ matchId: string }>();
  const matchId = params.matchId;
  return <TangoMatchRoom key={matchId} matchId={matchId} />;
}
