import type { Answer, AnswerLikes, LocalSummary } from "@lokale/contracts";
import { districtName } from "@lokale/domain";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { VerifiedBadge } from "@/components/ui/verified";
import { AnswerLikeButton } from "@/features/answer/answer-like-button";
import { formatClock } from "@/lib/format";

/** İnsan cevabı: beyaz kart, kenarlık, avatar + ad + mühür + "semt · saat". */
export function HumanAnswerCard({
  answer,
  local,
  responseMinutes,
  action,
  likes,
}: {
  answer: Answer;
  local: LocalSummary;
  responseMinutes?: number;
  action?: ReactNode;
  likes: AnswerLikes;
}) {
  const meta = [districtName(local.homeDistrict), formatClock(answer.createdAt), responseMinutes ? `${responseMinutes} dk'da cevapladı` : null, answer.editedAt !== null ? "düzenlendi" : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <article className="flex flex-col gap-3 rounded-[4px_14px_14px_14px] border border-line bg-paper p-4 lg:p-5">
      <div className="flex items-center gap-2.5">
        <Avatar name={local.name} color={local.color} src={local.avatarUrl} size={40} />
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="inline-flex flex-wrap items-center gap-2 text-body font-bold">
            {local.name}
            {local.verified && <VerifiedBadge />}
          </span>
          <span className="text-meta text-gray">{meta}</span>
        </div>
        {action}
      </div>
      <p className="text-body lg:text-body-l">{answer.text}</p>
      <AnswerLikeButton answer={answer} usefulCount={likes.usefulCount} likedByMe={likes.likedByMe} />
    </article>
  );
}
