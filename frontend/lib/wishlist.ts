import { request } from "./api";

export type WishlistPriority = "high" | "medium" | "low";

export interface WishlistItem {
  id: string;
  owner_slug: "ansh" | "anisha";
  title: string;
  url: string | null;
  price: string | null;
  notes: string | null;
  priority: WishlistPriority;
  received: boolean;
  purchased: boolean | null;
  purchased_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WishlistOverview {
  mine: WishlistItem[];
  partner: WishlistItem[];
  my_slug: "ansh" | "anisha";
  my_name: string;
  partner_slug: "ansh" | "anisha";
  partner_name: string;
}

export interface CreateWishlistItemInput {
  title: string;
  url?: string | null;
  price?: string | null;
  notes?: string | null;
  priority?: WishlistPriority;
}

export interface UpdateWishlistItemInput {
  title?: string;
  url?: string | null;
  price?: string | null;
  notes?: string | null;
  priority?: WishlistPriority;
  received?: boolean;
}

export async function getWishlistOverview(): Promise<WishlistOverview> {
  return request("/api/wishlist");
}

export async function createWishlistItem(
  input: CreateWishlistItemInput
): Promise<WishlistItem> {
  return request("/api/wishlist", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateWishlistItem(
  itemId: string,
  patch: UpdateWishlistItemInput
): Promise<WishlistItem> {
  return request(`/api/wishlist/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}

export async function setWishlistItemPurchased(
  itemId: string,
  purchased: boolean
): Promise<WishlistItem> {
  return request(`/api/wishlist/${itemId}/purchased`, {
    method: "PATCH",
    body: JSON.stringify({ purchased }),
  });
}

export async function deleteWishlistItem(itemId: string): Promise<void> {
  return request(`/api/wishlist/${itemId}`, { method: "DELETE" });
}
