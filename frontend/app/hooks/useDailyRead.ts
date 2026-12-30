"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getTodayRead,
  listReadArchive,
  saveDailyReadRating,
  selectTodayReadPick,
  toggleDailyRead,
  type DailyReadDetail,
} from "@/lib/api";

const ROLLOVER_HOUR_LOCAL = 6;

export function getLaDateKey(): string {
  // Shift back 6 hours so the cache key rolls over at 6:00 AM LA time (matching backend)
  const shifted = new Date(Date.now() - ROLLOVER_HOUR_LOCAL * 60 * 60 * 1000);
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(shifted);
  } catch {
    return shifted.toISOString().slice(0, 10);
  }
}

export function useTodayRead(active: boolean = true) {
  const queryClient = useQueryClient();
  const dateKey = getLaDateKey();
  const queryKey = ["reads", "today", dateKey] as const;

  const query = useQuery({
    queryKey,
    queryFn: () => getTodayRead(),
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
    refetchIntervalInBackground: false,
    refetchInterval: active ? 30 * 1000 : false,
    retry: 1,
  });

  const syncData = (updated: DailyReadDetail) => {
    queryClient.setQueryData(queryKey, updated);
    void queryClient.invalidateQueries({ queryKey: ["reads", "archive"] });
  };

  const toggleReadMutation = useMutation({
    mutationFn: ({ dailyReadId, isRead }: { dailyReadId: string; isRead?: boolean }) =>
      toggleDailyRead(dailyReadId, isRead),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });
    },
    onSuccess: syncData,
  });

  const rateMutation = useMutation({
    mutationFn: ({
      dailyReadId,
      rating,
    }: {
      dailyReadId: string;
      rating: -1 | 0 | 1;
    }) => saveDailyReadRating(dailyReadId, rating),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey });
    },
    onSuccess: syncData,
  });

  const selectPickMutation = useMutation({
    mutationFn: (index: number) => selectTodayReadPick(index),
    onMutate: async (index: number) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<DailyReadDetail>(queryKey);
      const picks = previous?.daily_picks ?? [];
      if (previous && previous.can_swap && index >= 0 && index < picks.length) {
        const nextPick = picks[index];
        queryClient.setQueryData<DailyReadDetail>(queryKey, {
          ...previous,
          article: nextPick.article,
          why_picked: nextPick.why_picked,
          discussion_prompts: nextPick.discussion_prompts,
          daily_picks: picks,
          active_pick_index: index,
          swapped_count: index,
          backup_picks: picks.filter((_, i) => i !== index),
        });
      }
      return { previous };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSuccess: syncData,
  });

  return {
    todayRead: query.data,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    toggleRead: toggleReadMutation.mutateAsync,
    saveRating: rateMutation.mutateAsync,
    selectPick: selectPickMutation.mutateAsync,
    isTogglingRead: toggleReadMutation.isPending,
    isSavingRating: rateMutation.isPending,
    isSwitchingPick: selectPickMutation.isPending,
  };
}

export function useReadArchive(enabled: boolean = true) {
  return useQuery({
    queryKey: ["reads", "archive"],
    queryFn: () => listReadArchive(30, 0),
    enabled,
    staleTime: 60 * 1000,
    refetchOnWindowFocus: true,
  });
}
