"use client";
import { channel } from "@lokale/contracts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useChannel } from "@/data/use-channel";
import { useSession } from "@/features/session";

export function useNotifications() {
  const { session } = useSession();
  const me = session?.user.id ?? null;
  const qc = useQueryClient();
  // Bildirim kanalı kullanıcıyı ilgilendiren her değişikliğin sinyalidir: listeler de tazelenir.
  useChannel(me ? channel.notifications(me) : null, [qk.notifications(), qk.myQuestions(), qk.inbox()]);
  const list = useInfiniteQuery({
    queryKey: qk.notifications(),
    queryFn: ({ pageParam }) => getRepository().listNotifications({ cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    enabled: !!me,
  });
  const markAll = useMutation({
    mutationFn: () => getRepository().markNotificationsRead(),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications() }),
  });
  // Tek bildirime tıklayınca sadece o okundu olur.
  const markOne = useMutation({
    mutationFn: (id: string) => getRepository().markNotificationsRead([id]),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.notifications() }),
  });
  const unread = list.data?.pages[0]?.unreadCount ?? 0;
  return { list, unread, markAll, markOne };
}
