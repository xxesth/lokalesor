"use client";
import { channel } from "@lokale/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useChannel } from "@/data/use-channel";
import { useMe } from "@/features/session";

/** Şehrin açık havuzu; pool:{şehir} kanalıyla canlı. Havuz lokalin kendi şehrine aittir. */
export function useOpenPool() {
  const { user } = useMe();
  useChannel(channel.pool(user.homeCity), [qk.openPool()]);
  const pool = useInfiniteQuery({
    queryKey: qk.openPool(),
    queryFn: ({ pageParam }) => getRepository().pageOpenPool({ cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    refetchInterval: 15_000,
  });
  return {
    ...pool,
    items: pool.data?.pages.flatMap(({ items }) => items) ?? [],
    totalCount: pool.data?.pages[0]?.totalCount ?? 0,
  };
}
