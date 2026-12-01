"use client";
import type { Id, InboxItem, Notification, NotificationKind } from "@lokale/contracts";
import { messages } from "@lokale/domain";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Fragment } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { Countdown } from "@/components/ui/countdown";
import { SystemSquareIcon } from "@/components/ui/icons";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { useNow } from "@/data/use-now";
import { cn } from "@/lib/cn";
import { dayHeading, notificationTime } from "@/lib/format";
import { useSession } from "@/features/session";
import { useNotifications } from "./use-notifications";

type Variant = "page" | "popover";

const TOURIST_KINDS: NotificationKind[] = ["question_assigned", "question_reassigned", "answer_received"];
/**
 * Sistemin kendiliğinden ürettiği bildirimler: gri sistem ikonu ve "· Otomatik" (kural 9 ve 10).
 * Atama bildirimlerinde `actor` lokal olarak dolu gelse de olayı insan değil sistem yapar.
 */
const AUTO_KINDS: NotificationKind[] = ["question_assigned", "question_reassigned", "new_question", "assignment_expired"];
/** Açıklama satırında sorunun ilk satırını gösteren türler (tasarım 7-bildirim). */
const EXCERPT_KINDS: NotificationKind[] = ["answer_received", "answer_rated"];

function hrefFor(n: Notification, isLocalRole: boolean): string {
  if (n.kind === "new_question") return `/lokal/gelen-kutusu?soru=${n.questionId}`;
  if (n.kind === "assignment_expired" || n.kind === "answer_rated") return isLocalRole ? "/lokal/gelen-kutusu" : `/soru/${n.questionId}`;
  return `/soru/${n.questionId}`;
}

/**
 * Bildirimin açıklama satırı ve acil kartı için gereken, zaten önbellekte olan listeler.
 * Sorgular sadece listede ilgili türde bildirim varsa çalışır.
 */
function useRelated(list: Notification[]) {
  const has = (kinds: NotificationKind[]) => list.some((n) => kinds.includes(n.kind));
  const mine = useQuery({ queryKey: qk.myQuestions(), queryFn: () => getRepository().listMyQuestions(), enabled: has(TOURIST_KINDS) });
  const inbox = useQuery({ queryKey: qk.inbox(), queryFn: () => getRepository().getInbox(), enabled: has(["new_question"]) });
  const archive = useQuery({ queryKey: qk.myArchive(), queryFn: () => getRepository().listMyArchive(), enabled: has(["answer_rated"]) });

  const questionText = new Map<Id, string>();
  mine.data?.forEach((s) => questionText.set(s.question.id, s.question.text));
  archive.data?.forEach((a) => questionText.set(a.questionId, a.questionText));
  const pending = new Map<Id, InboxItem>();
  inbox.data?.pending.forEach((p) => pending.set(p.question.id, p));
  return { questionText, pending };
}

function Icon({ n, auto, size }: { n: Notification; auto: boolean; size: number }) {
  if (n.actor && !auto) return <Avatar name={n.actor.name} color={n.actor.color} src={n.actor.avatarUrl} size={size} />;
  return (
    <span aria-hidden style={{ width: size, height: size }} className="inline-flex shrink-0 items-center justify-center rounded-full bg-paper ring-1 ring-inset ring-line-strong">
      <SystemSquareIcon size={14} />
    </span>
  );
}

function NotificationItem({
  n,
  variant,
  excerpt,
  pending,
  onNavigate,
}: {
  n: Notification;
  variant: Variant;
  excerpt: string | undefined;
  pending: InboxItem | undefined;
  onNavigate?: () => void;
}) {
  const now = useNow();
  const { role } = useSession();
  const { markOne } = useNotifications();
  const open = () => {
    if (!n.read) markOne.mutate(n.id);
    onNavigate?.();
  };
  const { title, detail } = messages.notificationParts(n.text);
  // Lokale yeni soru ve atama hâlâ açık: kart aciliyet çerçevesiyle, büyük geri sayım ve Cevapla düğmesiyle.
  const urgent = n.kind === "new_question" && !!pending && !!now && pending.assignment.deadline > now;
  const href = hrefFor(n, role === "local");
  const popover = variant === "popover";
  const auto = AUTO_KINDS.includes(n.kind) || !n.actor;

  const body = (
    <>
      <Icon n={n} auto={auto} size={popover ? 34 : 36} />
      <span className={cn("flex min-w-0 flex-1 flex-col", urgent ? "gap-1.5" : "gap-0.75")}>
        <span className={cn("text-ui", n.read && !urgent ? "font-medium" : "font-bold")}>{title}</span>
        {detail ? (
          <span className={cn("text-ink-2", popover ? "text-meta" : "text-small")}>{detail}</span>
        ) : excerpt ? (
          <span className={cn("truncate text-ink-2", popover ? "text-meta" : "text-small")}>{excerpt}</span>
        ) : null}
        {urgent ? (
          <span className="mt-1 flex items-center justify-between gap-3">
            <Countdown deadline={pending.assignment.deadline} assignedAt={pending.assignment.assignedAt} size="s" />
            <ButtonLink href={href} onClick={open} size="md">
              Cevapla
            </ButtonLink>
          </span>
        ) : (
          <span className="text-caption text-gray">
            {now ? notificationTime(n.createdAt, now) : ""}
            {auto && " · Otomatik"}
          </span>
        )}
      </span>
      {!n.read && (
        <span className="mt-1.5 h-2.25 w-2.25 shrink-0 rounded-full bg-nar">
          <span className="sr-only">Okunmadı</span>
        </span>
      )}
    </>
  );

  const box = cn("flex items-start gap-3 px-4 py-3.5", !n.read && "bg-mist", urgent && "bg-mist ring-[1.5px] ring-inset ring-nar");
  return (
    <li className={cn("border-b", n.read ? "border-line" : "border-paper")}>
      {urgent ? (
        <div className={box}>{body}</div>
      ) : (
        <Link href={href} onClick={open} className={cn(box, "hover:text-ink")}>
          {body}
        </Link>
      )}
    </li>
  );
}

/** "Tümünü okundu yap"; sayfada üst çubuğun sağında, açılır kutuda başlık satırında. */
export function MarkAllReadButton({ className }: { className?: string }) {
  const { unread, markAll } = useNotifications();
  return (
    <button
      type="button"
      disabled={unread === 0 || markAll.isPending}
      onClick={() => markAll.mutate()}
      className={cn("h-11 shrink-0 px-1 text-small font-bold disabled:text-gray", className)}
    >
      Tümünü okundu yap
    </button>
  );
}

/** popover: masaüstü zil kutusu (ilk 4, gün başlığı yok). page: /bildirimler (gün başlıklarıyla). */
export function NotificationList({ variant = "page", limit, onNavigate }: { variant?: Variant; limit?: number; onNavigate?: () => void }) {
  const { list, markAll } = useNotifications();
  const now = useNow();
  const all = list.data ?? [];
  const items = limit ? all.slice(0, limit) : all;
  const { questionText, pending } = useRelated(items);

  const groups: { day: string | null; items: Notification[] }[] = [];
  for (const n of items) {
    const day = variant === "page" && now ? dayHeading(n.createdAt, now) : null;
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(n);
    else groups.push({ day, items: [n] });
  }

  return (
    <div className="flex flex-col">
      {list.isLoading && <Loading />}
      <ErrorNote error={list.error} onRetry={() => void list.refetch()} />
      <ErrorNote error={markAll.error} />
      {list.data && list.data.length === 0 && <EmptyState title="Henüz bildirim yok">Yeni bir şey olunca burada göreceksin.</EmptyState>}
      {groups.map((g, i) => (
        <Fragment key={g.day ?? i}>
          {g.day && <h2 className={cn("px-4 pb-2 text-meta font-bold text-gray", i === 0 ? "pt-4" : "pt-4.5")}>{g.day}</h2>}
          <ul>
            {g.items.map((n) => (
              <NotificationItem
                key={n.id}
                n={n}
                variant={variant}
                excerpt={EXCERPT_KINDS.includes(n.kind) ? questionText.get(n.questionId) : undefined}
                pending={pending.get(n.questionId)}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </Fragment>
      ))}
    </div>
  );
}
