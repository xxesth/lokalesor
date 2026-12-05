"use client";
import type { Answer, AnswerLikes } from "@lokale/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ThumbUpIcon } from "@/components/ui/icons";
import { ErrorNote } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useSession } from "@/features/session";
import { cn } from "@/lib/cn";

export function AnswerLikeButton({ answer, usefulCount, likedByMe }: AnswerLikes & { answer: Answer }) {
  const { session } = useSession();
  const qc = useQueryClient();
  const like = useMutation({
    mutationFn: () => getRepository().likeAnswer(answer.id),
    onSuccess: () => Promise.all([
      qk.thread(answer.questionId), qk.profile(answer.localId), qk.popularLists(), qk.similarLists(),
    ].map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
  const count = Math.max(usefulCount, like.data?.usefulCount ?? 0);
  const liked = likedByMe || like.isSuccess;
  if (!session || session.user.id === answer.localId) {
    return <span className="inline-flex items-center gap-1.5 text-small text-ink-2"><ThumbUpIcon size={14} /> {count} faydalı</span>;
  }
  return (
    <div className="relative z-10 flex flex-col items-start gap-1">
      <button
        type="button"
        className={cn("inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-small font-semibold", liked ? "bg-mist text-ink" : "text-ink-2 hover:bg-mist")}
        disabled={liked || like.isPending}
        aria-pressed={liked}
        onClick={() => like.mutate()}
      >
        <ThumbUpIcon size={14} />
        {liked ? "Beğenildi" : "Beğen"} · {count}
      </button>
      <ErrorNote error={like.error} />
    </div>
  );
}
