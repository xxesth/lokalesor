"use client";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorNote, Loading, useAnnouncer } from "@/components/ui/misc";
import { Countdown } from "@/components/ui/countdown";
import { InboxIcon } from "@/components/ui/icons";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { useRouter, useSearchParams } from "next/navigation";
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

const INBOX = "/lokal/gelen-kutusu";

/**
 * Telefon: liste → Cevapla ekranı. Masaüstü: e-posta istemcisi düzeni (solda liste, sağda cevap).
 * `?soru=<id>` o soruyu seçer. Telefonda Cevapla ekranı tamamen bu adresle açılır (karttan da, bildirimden de),
 * böylece geri tuşu ve tarayıcı geçmişi doğal çalışır; soru artık bekleyenlerde yoksa liste görünür.
 * Yazılan cevap sayfada da tutulur: süre dolup soru başkasına geçerse metin kaybolmaz, uyarıyla gösterilir.
 */
export function InboxPage() {
  const { user } = useMe();
  const inbox = useInbox();
  const router = useRouter();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ id: string; question: string; text: string } | null>(null);
  const isMobile = useMediaQuery(MOBILE_QUERY);
  const wanted = useSearchParams().get("soru");
  const data = inbox.data;
  const wantedItem = wanted ? data?.pending.find((p) => p.question.id === wanted) : undefined;
  const selected = data?.pending.find((p) => p.assignment.id === selectedId) ?? wantedItem ?? data?.pending[0] ?? null;
  const answerScreen = isMobile && !!wantedItem;
  // Taslağın ait olduğu atama artık bekleyenlerde yok ve gönderen biz değiliz → süre doldu.
  const lost = draft && data && draft.text.trim() && !data.pending.some((p) => p.assignment.id === draft.id) ? draft : null;
  const draftFor = (p: { assignment: { id: string }; question: { text: string } }) => (text: string) =>
    setDraft({ id: p.assignment.id, question: p.question.text, text });
  const left = data ? Math.max(0, data.capacity.limit - data.capacity.used) : 0;
  const [status, announce] = useAnnouncer();
  const onDone = (touristName: string, close: () => void) => (r: AnswerFormResult) => {
    setDraft(null);
    close();
    announce(answerResultText(r, touristName));
  };

  const lostNotice = lost && (
    <section role="alert" className="flex flex-col gap-2 rounded-panel border border-line-strong p-4">
      <h2 className="text-body font-bold">Süren doldu, soru sıradaki lokale geçti.</h2>
      <p className="text-small text-ink-2">{lost.question}</p>
      <p className="text-small text-gray">Yazdığın cevap:</p>
      <p className="whitespace-pre-wrap rounded-control bg-mist p-3 text-ui">{lost.text}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="md"
          onClick={() => {
            void navigator.clipboard?.writeText(lost.text).then(() => announce("Metin kopyalandı."));
          }}
        >
          Metni kopyala
        </Button>
        <Button variant="text" onClick={() => setDraft(null)}>
          Tamam
        </Button>
      </div>
    </section>
  );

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
          <FlowHeader backHref={INBOX} title="Cevapla" right={<Countdown deadline={selected.assignment.deadline} assignedAt={selected.assignment.assignedAt} size="s" />} />
          <div className="px-4 pb-28 pt-5">
            <AnswerForm
              key={selected.assignment.id}
              item={selected}
              assignmentId={selected.assignment.id}
              onTextChange={draftFor(selected)}
              onDone={onDone(selected.touristName, () => router.replace(INBOX))}
            />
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
        {lostNotice}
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
                    if (isMobile) router.push(`${INBOX}?soru=${p.question.id}`);
                    else setSelectedId(p.assignment.id);
                  }}
                />
              ))}
              {/* E-posta istemcisi düzeni: bugünkü cevapların listenin altında (masaüstü). */}
              {answered && <div className="hidden px-4 pb-4 pt-5 lg:block">{answered}</div>}
            </div>
            {selected && (
              <div className="hidden min-w-0 flex-1 flex-col gap-4 p-6 lg:flex">
                <AnswerForm
                  key={selected.assignment.id}
                  item={selected}
                  assignmentId={selected.assignment.id}
                  onTextChange={draftFor(selected)}
                  onDone={onDone(selected.touristName, () => setSelectedId(null))}
                />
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
