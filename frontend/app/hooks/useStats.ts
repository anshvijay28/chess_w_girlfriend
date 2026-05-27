"use client";

import { useQuery } from "@tanstack/react-query";
import { getStats } from "@/lib/api";
import { useInitialQueryLoading } from "./useInitialQueryLoading";

export function useStats() {
  const query = useQuery({
    queryKey: ["stats"],
    queryFn: getStats,
    staleTime: 60 * 1000,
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
