"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createChessGame,
  getChessGame,
  listChessGames,
  makeChessMove,
  resignChessGame,
  undoChessMove,
  type ChessGameDetail,
} from "@/lib/api";

export function useChessGames() {
  return useQuery({
    queryKey: ["chess", "games"],
    queryFn: listChessGames,
    staleTime: 30 * 1000,
  });
}

export function useChessGame(sessionId: string | null, active: boolean = true) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["chess", "game", sessionId],
    queryFn: () => getChessGame(sessionId!),
    enabled: !!sessionId,
    staleTime: 0,
    refetchInterval: active ? 2000 : false,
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
    onSuccess: (game) => {
      queryClient.setQueryData(["chess", "game", sessionId], game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const undoMutation = useMutation({
    mutationFn: () => undoChessMove(sessionId!),
    onSuccess: (game) => {
      queryClient.setQueryData(["chess", "game", sessionId], game);
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const resignMutation = useMutation({
    mutationFn: () => resignChessGame(sessionId!),
    onSuccess: (game) => {
      queryClient.setQueryData(["chess", "game", sessionId], game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
      queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });

  const createMutation = useMutation({
    mutationFn: createChessGame,
    onSuccess: (game: ChessGameDetail) => {
      queryClient.setQueryData(["chess", "game", game.session_id], game);
      queryClient.invalidateQueries({ queryKey: ["chess", "games"] });
    },
  });

  return {
    game: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    makeMove: moveMutation.mutateAsync,
    undoMove: undoMutation.mutateAsync,
    resign: resignMutation.mutateAsync,
    createGame: createMutation.mutateAsync,
    isMoving: moveMutation.isPending,
    isUndoing: undoMutation.isPending,
    isResigning: resignMutation.isPending,
    isCreating: createMutation.isPending,
  };
}
