"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createChessGame,
  getChessGame,
  listChessGames,
  makeChessMove,
  pauseChessClock,
  resignChessGame,
  resumeChessClock,
  undoChessMove,
  updateChessGameSetup,
  type ChessGameDetail,
  type CreateGameOptions,
} from "@/lib/api";

export function useChessGames() {
  return useQuery({
    queryKey: ["chess", "games"],
    queryFn: listChessGames,
    staleTime: 5 * 1000,
    refetchInterval: 5000,
    refetchOnWindowFocus: true,
  });
}

export function useChessGame(sessionId: string | null, active: boolean = true) {
  const queryClient = useQueryClient();
  const gameQueryKey = ["chess", "game", sessionId] as const;

  const query = useQuery({
    queryKey: gameQueryKey,
    queryFn: () => getChessGame(sessionId!),
    enabled: !!sessionId,
    staleTime: 0,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: (q) => (active && !q.state.data?.is_game_over ? 2000 : false),
  });

  const moveMutation = useMutation({
    mutationFn: ({
      from,
      to,
      promotion,
    }: {
      from: string;
      to: string;
      promotion?: string;
    }) => makeChessMove(sessionId!, from, to, promotion),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: gameQueryKey });
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => undoChessMove(sessionId!),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: gameQueryKey });
    },
  });

  const resignMutation = useMutation({
    mutationFn: () => resignChessGame(sessionId!),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: gameQueryKey });
    },
  });

  const setupMutation = useMutation({
    mutationFn: ({
      startingFen,
      isChess960,
    }: {
      startingFen: string;
      isChess960: boolean;
    }) => updateChessGameSetup(sessionId!, startingFen, isChess960),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
    },
  });

  const pauseMutation = useMutation({
    mutationFn: () => pauseChessClock(sessionId!),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: gameQueryKey });
    },
  });

  const resumeMutation = useMutation({
    mutationFn: () => resumeChessClock(sessionId!),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: gameQueryKey });
    },
    onSuccess: (game) => {
      queryClient.setQueryData(gameQueryKey, game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
    },
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: gameQueryKey });
    },
  });

  const createMutation = useMutation({
    mutationFn: (options?: CreateGameOptions) => createChessGame(options),
    onSuccess: (game: ChessGameDetail) => {
      queryClient.setQueryData(["chess", "game", game.session_id], game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
    },
  });

  return {
    game: query.data,
    dataUpdatedAt: query.dataUpdatedAt,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    makeMove: moveMutation.mutateAsync,
    undoMove: undoMutation.mutateAsync,
    resign: resignMutation.mutateAsync,
    pauseClock: pauseMutation.mutateAsync,
    resumeClock: resumeMutation.mutateAsync,
    updateSetup: setupMutation.mutateAsync,
    createGame: createMutation.mutateAsync,
    isMoving: moveMutation.isPending,
    isUndoing: undoMutation.isPending,
    isResigning: resignMutation.isPending,
    isTogglingClock: pauseMutation.isPending || resumeMutation.isPending,
    isUpdatingSetup: setupMutation.isPending,
    isCreating: createMutation.isPending,
  };
}
