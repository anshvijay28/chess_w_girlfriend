"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createTangoMatch,
  getTangoStats,
  listTangoMatches,
} from "@/lib/tango/api";
import type {
  CreateTangoMatchOptions,
  TangoMatchDetail,
} from "@/lib/tango/types";
import { useInitialQueryLoading } from "./useInitialQueryLoading";

export function useTangoMatches() {
  return useQuery({
    queryKey: ["tango", "matches"],
    queryFn: listTangoMatches,
    staleTime: 3 * 1000,
    refetchInterval: 4000,
    refetchOnWindowFocus: true,
  });
}

export function useTangoStats() {
  const query = useQuery({
    queryKey: ["tango", "stats"],
    queryFn: getTangoStats,
    staleTime: 15 * 1000,
    refetchOnWindowFocus: true,
  });

  const isInitialLoading = useInitialQueryLoading(
    query.isPending,
    query.data !== undefined
  );

  return {
    stats: query.data,
    isLoading: isInitialLoading,
    refetch: query.refetch,
  };
}

export function useCreateTangoMatch() {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (options?: CreateTangoMatchOptions) => createTangoMatch(options),
    onSuccess: (match: TangoMatchDetail) => {
      queryClient.setQueryData(["tango", "match", match.session_id], match);
      void queryClient.invalidateQueries({ queryKey: ["tango", "matches"] });
      void queryClient.invalidateQueries({ queryKey: ["tango", "stats"] });
    },
  });

  return {
    createMatch: mutation.mutateAsync,
    isCreating: mutation.isPending,
  };
}
