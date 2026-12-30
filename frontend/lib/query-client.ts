import { QueryClient } from "@tanstack/react-query";
import type { Query } from "@tanstack/query-core";

export const PERSIST_MAX_AGE_MS = 1000 * 60 * 60 * 24;

export const PERSIST_CACHE_KEY = "chess_w_girlfriend_query_cache";

export const PERSIST_CACHE_BUSTER = "v3";

export const PERSISTED_QUERY_ROOTS = new Set(["auth", "chess", "stats", "reads"]);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        gcTime: PERSIST_MAX_AGE_MS,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function shouldPersistQuery(queryKey: readonly unknown[]): boolean {
  const root = queryKey[0];
  return typeof root === "string" && PERSISTED_QUERY_ROOTS.has(root);
}

export function shouldDehydrateQuery(query: Query): boolean {
  return query.state.status === "success" && shouldPersistQuery(query.queryKey);
}
