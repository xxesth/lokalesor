"use client";
import type { ListPage } from "@lokale/contracts";
import { useInfiniteQuery, type QueryKey } from "@tanstack/react-query";

export function useCursorList<T>(
  queryKey: QueryKey,
  fetchPage: (cursor?: string) => Promise<ListPage<T>>,
  refresh?: number | ((items: T[]) => number | false),
) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetchPage(pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: typeof refresh === "function"
      ? (query) => refresh(query.state.data?.pages.flatMap(({ items }) => items) ?? [])
      : refresh,
  });
  return { ...query, items: query.data?.pages.flatMap(({ items }) => items) ?? [] };
}
