import type { ArchivedAnswer } from "@lokale/contracts";
import { TOPIC_LABELS } from "@lokale/domain";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { SealIcon } from "@/components/ui/icons";
import { AnswerLikeButton } from "@/features/answer/answer-like-button";
import { cn } from "@/lib/cn";
import { formatDayMonth } from "@/lib/format";

/** Arşiv kaydı: ana sayfa, benzer cevaplar ve profil ortak kullanır. */
export function ArchiveItem({
  item,
  variant = "list",
  showTopic = true,
  showLocal = true,
  headingLevel = 3,
  size = "m",
  href,
  onOpen,
}: {
  item: ArchivedAnswer;
  /** list: çizgiyle ayrılmış satır · card: kenarlıklı kart (benzer cevaplar) */
  variant?: "list" | "card";
  showTopic?: boolean;
  showLocal?: boolean;
  /** Sayfada üstünde h2 yoksa (ör. Soru arşivim) 2 verilir; başlık seviyesi atlamasın. */
  headingLevel?: 2 | 3;
  /** m: ana sayfa ve listeler (16/22) · profile: profil sayfası (telefonda 15/21, masaüstünde 19/26) */
  size?: "m" | "profile";
  /** Verilirse soru başlığı bağlantı olur (ör. Cevaplarım → soru detayı). */
  href?: string;
  /** Verilirse bütün kart tıklanır (başlık düğmesi kartı kaplar); ör. benzer cevaplarda ayrıntı paneli. */
  onOpen?: () => void;
}) {
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <article
      className={cn(
        "flex flex-col gap-2",
        variant === "card" ? "rounded-card border border-line bg-paper p-4" : "py-5",
        onOpen && "relative transition-colors hover:border-ink has-focus-visible:border-ink",
      )}
    >
      {showTopic && <span className="text-caption font-semibold text-gray">{TOPIC_LABELS[item.topic]}</span>}
      <H className={size === "profile" ? "text-ui leading-5.25 font-bold lg:text-lead-l lg:leading-6.5" : "text-body leading-5.5 font-bold"}>
        {onOpen ? (
          <button type="button" onClick={onOpen} className="text-left after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
            {item.questionText}
          </button>
        ) : href ? (
          <Link href={href} className="hover:underline hover:underline-offset-4">
            {item.questionText}
          </Link>
        ) : (
          item.questionText
        )}
      </H>
      <p className="text-ui text-ink-2">&ldquo;{item.answer.text}&rdquo;</p>
      <div className={cn("mt-1 flex flex-wrap items-center gap-2 text-meta", size === "profile" && "lg:text-small")}>
        {showLocal && (
          <Link href={`/profil/${item.local.id}`} className="relative z-10 -my-2.5 inline-flex min-h-11 items-center gap-2 font-semibold hover:text-ink">
            <Avatar name={item.local.name} color={item.local.color} src={item.local.avatarUrl} size={24} />
            {item.local.name}
          </Link>
        )}
        <span className="text-gray">
          {showLocal ? "· " : ""}
          {formatDayMonth(item.answer.createdAt)}
          {item.answer.editedAt !== null && " · düzenlendi"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2 text-ink-2">
          {variant === "card" && (
            <span className="inline-flex items-center gap-1.5">
              <SealIcon size={14} /> <span className="font-semibold">Lokal onaylı</span>
            </span>
          )}
          <AnswerLikeButton answer={item.answer} usefulCount={item.usefulCount} likedByMe={item.likedByMe} />
        </div>
      </div>
    </article>
  );
}
