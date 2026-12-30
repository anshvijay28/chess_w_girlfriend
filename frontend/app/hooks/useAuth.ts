"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, getMe, login, logout } from "@/lib/api";
import { useInitialQueryLoading } from "./useInitialQueryLoading";

export function useAuth() {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ["auth", "me"],
    queryFn: getMe,
    retry: false,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });

  const isInitialLoading = useInitialQueryLoading(
    meQuery.isPending,
    meQuery.data !== undefined || meQuery.isError
  );

  const loginMutation = useMutation({
    mutationFn: ({ player, password }: { player: "ansh" | "anisha"; password: string }) =>
      login(player, password),
    onSuccess: (player) => {
      queryClient.removeQueries({ queryKey: ["chess"] });
      queryClient.removeQueries({ queryKey: ["stats"] });
      queryClient.setQueryData(["auth", "me"], player);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      queryClient.setQueryData(["auth", "me"], null);
      queryClient.clear();
    },
  });

  const errorMessage =
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? "Login failed."
        : null;

  return {
    player: meQuery.data ?? null,
    isAuthenticated: !!meQuery.data,
    isLoading: isInitialLoading,
    isChecking: meQuery.isFetching,
    login: loginMutation.mutateAsync,
    logout: logoutMutation.mutateAsync,
    isLoggingIn: loginMutation.isPending,
    loginError: errorMessage,
    refetch: meQuery.refetch,
  };
}
