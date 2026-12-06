"use client";
import { channel } from "@lokale/contracts";
import { useInfiniteQuery } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useChannel } from "@/data/use-channel";
import { useMe } from "@/features/session";

/** Seçili şehrin açık havuzu; pool:{şehir} kanalıyla canlı. */
export function useOpenPool() {
  const { currentCity } = useMe();
  const key = qk.openPoolCity(currentCity);
  useChannel(channel.pool(currentCity), [key]);
  const pool = useInfiniteQuery({
    queryKey: key,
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
