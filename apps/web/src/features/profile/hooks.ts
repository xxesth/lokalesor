"use client";
import { channel, type Id } from "@lokale/contracts";
import { useQuery } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useChannel } from "@/data/use-channel";
import { useSession } from "@/features/session";

export function useLocalProfile(id: Id | null) {
  const { session } = useSession();
  const own = id && id === session?.user.id ? id : null;
  const key = qk.profile(id ?? "-");
  useChannel(own ? channel.inbox(own) : null, [key]);
  useChannel(own ? channel.notifications(own) : null, [key]);
  return useQuery({
    queryKey: key,
    queryFn: () => getRepository().getLocalProfile(id!),
    enabled: !!id,
    refetchOnMount: "always",
  });
}
