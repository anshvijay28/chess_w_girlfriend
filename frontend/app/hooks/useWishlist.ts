"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createWishlistItem,
  deleteWishlistItem,
  getWishlistOverview,
  setWishlistItemPurchased,
  updateWishlistItem,
  type CreateWishlistItemInput,
  type UpdateWishlistItemInput,
} from "@/lib/wishlist";
import { useAuth } from "./useAuth";

const WISHLIST_KEY = ["wishlist"] as const;

export function useWishlist() {
  const { player } = useAuth();
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: [...WISHLIST_KEY, player?.slug ?? "anon"],
    queryFn: getWishlistOverview,
    enabled: Boolean(player),
    staleTime: 10 * 1000,
    refetchInterval: player ? 20 * 1000 : false,
    refetchOnWindowFocus: true,
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: WISHLIST_KEY });
  };

  const createMutation = useMutation({
    mutationFn: (input: CreateWishlistItemInput) => createWishlistItem(input),
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      itemId,
      patch,
    }: {
      itemId: string;
      patch: UpdateWishlistItemInput;
    }) => updateWishlistItem(itemId, patch),
    onSuccess: invalidate,
  });

  const purchasedMutation = useMutation({
    mutationFn: ({
      itemId,
      purchased,
    }: {
      itemId: string;
      purchased: boolean;
    }) => setWishlistItemPurchased(itemId, purchased),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (itemId: string) => deleteWishlistItem(itemId),
    onSuccess: invalidate,
  });

  return {
    overview: query.data,
    isLoading: query.isLoading,
    error: query.error,
    createItem: createMutation.mutateAsync,
    updateItem: updateMutation.mutateAsync,
    setPurchased: purchasedMutation.mutateAsync,
    deleteItem: deleteMutation.mutateAsync,
    isCreating: createMutation.isPending,
    isUpdating: updateMutation.isPending || purchasedMutation.isPending,
    isDeleting: deleteMutation.isPending,
  };
}
