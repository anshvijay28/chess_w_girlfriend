"use client";

import { useIsRestoring } from "@tanstack/react-query";

export function useInitialQueryLoading(
  isPending: boolean,
  hasCachedData: boolean
): boolean {
  const isRestoring = useIsRestoring();
  if (isRestoring) {
    return true;
  }
  return isPending && !hasCachedData;
}
