"use client";
import { EmptyState, ErrorNote, Loading, useAnnouncer } from "@/components/ui/misc";
import { Countdown } from "@/components/ui/countdown";
import { InboxIcon } from "@/components/ui/icons";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { TOPIC_LABELS, districtName } from "@lokale/domain";
import { AnswerForm, answerResultText, type AnswerFormResult } from "@/features/answer";
import { PoolSection } from "@/features/pool";
import { MOBILE_QUERY, useMediaQuery } from "@/lib/use-media-query";
import { useMe } from "@/features/session";
import { AppHeader } from "@/features/shell";
import { CapacityMeter } from "./capacity-meter";
import { useInbox } from "./hooks";
import { InboxItem } from "./inbox-item";

/**
 * Telefon: liste → Cevapla ekranı. Masaüstü: e-posta istemcisi düzeni (solda liste, sağda cevap).
 * `?soru=<id>` (bildirimdeki "Cevapla") o soruyu seçer; telefonda doğrudan Cevapla ekranını açar.
 */
export function InboxPage() {
  const { user } = useMe();
  const inbox = useInbox();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const wanted = useSearchParams().get("soru");
  const data = inbox.data;
  const wantedItem = wanted ? data?.pending.find((p) => p.question.id === wanted) : undefined;
  const selected = data?.pending.find((p) => p.assignment.id === selectedId) ?? wantedItem ?? data?.pending[0] ?? null;
  const answerScreen = mobileOpen || (isMobile && !!wantedItem && selectedId === null);
  const left = data ? Math.max(0, data.capacity.limit - data.capacity.used) : 0;
  const [status, announce] = useAnnouncer();
  const onDone = (touristName: string, close: () => void) => (r: AnswerFormResult) => {
    close();
    announce(answerResultText(r, touristName));
  };

  const answered = data && data.answeredToday.length > 0 && (
    <section className="flex flex-col gap-3">
      <h2 className="border-b border-line pb-2.5 text-small font-bold text-gray">Bugün cevapladıkların</h2>
      {data.answeredToday.map((a) => (
        <div key={a.answer.id} className="flex flex-col gap-1 border-b border-line pb-3">
          <span className="text-meta font-semibold text-gray">
            {TOPIC_LABELS[a.question.topic]}
            {a.question.district ? ` · ${districtName(a.question.district)}` : ""}
          </span>
          <span className="text-ui leading-5.25 text-ink-2">{a.question.text}</span>
          <span className="inline-flex items-center gap-1.5 text-meta text-gray">
            <span className="h-2.5 w-2.5 rounded-full bg-ink" /> Cevaplandı · {a.touristName} · {a.responseMinutes} dk&apos;da
          </span>
        </div>
      ))}
    </section>
  );

  // Duyuru bölgesi iki görünümde de aynı yerde durur, böylece ekran değişince silinmez.
  // Telefonda Cevapla ekranı
  if (answerScreen && selected) {
    return (
      <>
        {status}
        <main id="icerik" tabIndex={-1} className="focus:outline-none lg:hidden">
          <h1 className="sr-only">Cevapla</h1>
          <FlowHeader backHref="/lokal/gelen-kutusu" title="Cevapla" right={<Countdown deadline={selected.assignment.deadline} assignedAt={selected.assignment.assignedAt} size="s" />} />
          <div className="px-4 pb-28 pt-5">
            <AnswerForm key={selected.assignment.id} item={selected} assignmentId={selected.assignment.id} onDone={onDone(selected.touristName, () => {
                setMobileOpen(false);
                setSelectedId(null);
              })} />
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      {status}
      <AppHeader />
      <Page className="flex flex-col gap-6">
        {/* Telefonda kapasite üstte; masaüstünde başlıkla aynı satırda, sağda. */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          {data && (
            <div className="lg:order-2">
              <CapacityMeter capacity={data.capacity} color={user.color} />
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4 lg:order-1">
            <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-l">Gelen kutusu</h1>
            {data && <span className="text-ui text-gray lg:hidden">{data.pending.length} soru bekliyor</span>}
          </div>
        </div>
        {inbox.isLoading && <Loading />}
        <ErrorNote error={inbox.error} onRetry={() => void inbox.refetch()} />
        {data && data.pending.length === 0 && (
          <EmptyState icon={<InboxIcon size={56} className="text-line-strong" />} title="Şu an sana atanmış soru yok">
            {left > 0 ? `Bugün ${left} soru daha alabilirsin. Yeni soru gelince zil çalacak.` : "Bugünlük kapasiten doldu. Yarın görüşürüz!"}
          </EmptyState>
        )}
        {data && data.pending.length > 0 && (
          <div className="flex flex-col gap-3 lg:flex-row lg:gap-0 lg:overflow-hidden lg:rounded-panel-l lg:border lg:border-line">
            <div className="flex w-full flex-col gap-3 lg:w-[320px] lg:shrink-0 lg:gap-0 lg:border-r lg:border-line">
              {data.pending.map((p) => (
                <InboxItem
                  key={p.assignment.id}
                  item={p}
                  selected={selected?.assignment.id === p.assignment.id}
                  onOpen={() => {
                    setSelectedId(p.assignment.id);
                    if (isMobile) setMobileOpen(true);
                  }}
                />
              ))}
              {/* E-posta istemcisi düzeni: bugünkü cevapların listenin altında (masaüstü). */}
              {answered && <div className="hidden px-4 pb-4 pt-5 lg:block">{answered}</div>}
            </div>
            {selected && (
              <div className="hidden min-w-0 flex-1 flex-col gap-4 p-6 lg:flex">
                <AnswerForm key={selected.assignment.id} item={selected} assignmentId={selected.assignment.id} onDone={onDone(selected.touristName, () => setSelectedId(null))} />
              </div>
            )}
          </div>
        )}
        <PoolSection />
        {answered && <div className={data && data.pending.length > 0 ? "lg:hidden" : undefined}>{answered}</div>}
      </Page>
    </>
  );
}
