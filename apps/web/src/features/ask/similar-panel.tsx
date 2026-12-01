"use client";
import type { AnswerSummary, Id, SimilarAnswer } from "@lokale/contracts";
import { TOPIC_LABELS } from "@lokale/domain";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { SystemSquareIcon, ThumbUpIcon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { formatDayMonth } from "@/lib/format";
import { ArchiveItem } from "@/features/archive";
import { HumanAnswerCard } from "@/features/question";

/**
 * Göndermeden önce arşivde benzer, lokal onaylı cevaplar (brief #12, ADR-039).
 * Kartlar tıklanır (ayrıntı paneli); altında kaynaklı otomatik özet.
 */
export function SimilarAnswersPanel({
  items,
  question,
  onOpen,
  onEnough,
  onDismiss,
}: {
  items: SimilarAnswer[] | undefined;
  /** özet isteğine giden soru metni (gecikmeli) */
  question: string;
  onOpen: (answerId: Id) => void;
  onEnough: () => void;
  onDismiss: () => void;
}) {
  // Panel telefon ve masaüstü yerleşiminde iki kez basılıyor (biri gizli); id tekil olmalı.
  const titleId = useId();
  if (!items?.length) return null;
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-panel bg-mist p-4">
      <div>
        <h2 id={titleId} className="text-lead font-bold">
          Benzer sorular cevaplanmış
        </h2>
        <p className="text-small text-gray">Belki aradığın cevap zaten burada. Ayrıntı için birine dokun.</p>
      </div>
      {items.map((a) => (
        <ArchiveItem key={a.answer.id} item={a} variant="card" showTopic={false} onOpen={() => onOpen(a.answer.id)} />
      ))}
      <SummaryBlock question={question} items={items} onSource={onOpen} />
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" onClick={onEnough}>
          Bu yeterli
        </Button>
        <Button onClick={onDismiss}>Yine de sor</Button>
      </div>
    </section>
  );
}

/**
 * Otomatik özet: otomatik mesaj biçiminde (kutusuz, gri, kare ikon; robot ikonu yok, kural 10), insan cevaplarından ayrı.
 * Ayrı ve yavaş bir istek: yüklenirken iskelet, özet yoksa (null ya da hata) hiç gösterilmez.
 */
function SummaryBlock({ question, items, onSource }: { question: string; items: SimilarAnswer[]; onSource: (answerId: Id) => void }) {
  const answerIds = items.map((a) => a.answer.id);
  const summary = useQuery({
    queryKey: qk.summary(question, answerIds),
    queryFn: () => getRepository().summarizeAnswers({ question, answerIds }),
    enabled: question.length >= 10 && answerIds.length > 0,
    staleTime: Infinity,
    retry: false,
  });
  if (summary.isLoading) {
    return (
      <div aria-busy="true" className="flex items-start gap-2.5 pt-1">
        <SystemSquareIcon className="mt-1 shrink-0" />
        <div className="flex flex-1 flex-col gap-2">
          <span className="text-caption font-semibold text-gray">Otomatik özet hazırlanıyor…</span>
          <span aria-hidden className="h-3 w-full animate-pulse rounded-chip bg-line" />
          <span aria-hidden className="h-3 w-4/5 animate-pulse rounded-chip bg-line" />
        </div>
      </div>
    );
  }
  if (!summary.data) return null;
  return <SummaryText summary={summary.data} items={items} onSource={onSource} />;
}

function SummaryText({ summary, items, onSource }: { summary: AnswerSummary; items: SimilarAnswer[]; onSource: (answerId: Id) => void }) {
  const byId = new Map(items.map((a, i) => [a.answer.id, { n: i + 1, a }]));
  return (
    <div className="flex items-start gap-2.5 border-t border-line pt-3">
      <SystemSquareIcon className="mt-1 shrink-0" />
      <div className="flex flex-col gap-1">
        <span className="text-caption font-semibold text-gray">Otomatik özet · yukarıdaki cevaplardan</span>
        <p className="text-small text-ink-2">
          {summary.sentences.map((s, i) => (
            <span key={i}>
              {s.text}
              {s.sources.map((id) => {
                const src = byId.get(id);
                if (!src) return null;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSource(id)}
                    aria-label={`Kaynak ${src.n}: ${src.a.local.name} cevabı`}
                    className="-my-3 ml-0.5 inline-flex min-h-11 min-w-6 items-center justify-center align-baseline text-meta font-bold text-ink underline underline-offset-2"
                  >
                    [{src.n}]
                  </button>
                );
              })}{" "}
            </span>
          ))}
        </p>
        <span className="text-meta text-gray">Lokallerin cevaplarından otomatik derlendi, yeni bilgi eklemez.</span>
      </div>
    </div>
  );
}

/** Göndermeden önce: çok benzer bir soru daha önce cevaplanmış (ADR-039). Siyah kenarlık; nar sadece aciliyet için. */
export function DuplicateNote({ dup, onOpen, onSendAnyway, sending }: { dup: SimilarAnswer; onOpen: () => void; onSendAnyway: () => void; sending: boolean }) {
  const titleId = useId();
  const ref = useRef<HTMLElement>(null);
  // Görününce bir kez odak alsın: ekran okuyucu uyarıyı hemen okur.
  useEffect(() => ref.current?.focus(), []);
  return (
    <section
      ref={ref}
      aria-labelledby={titleId}
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-panel border border-ink p-4 focus:outline-none"
    >
      <div>
        <h2 id={titleId} className="text-lead font-bold">
          Bu soru daha önce soruldu
        </h2>
        <p className="text-small text-gray">
          {dup.local.name} {formatDayMonth(dup.answer.createdAt)} tarihinde cevaplamış. Önce ona bak, yetmezse yine gönderebilirsin.
        </p>
      </div>
      <p className="text-ui font-semibold">&ldquo;{dup.questionText}&rdquo;</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="secondary" onClick={onOpen}>
          Cevabı gör
        </Button>
        <Button onClick={onSendAnyway} disabled={sending}>
          Yine de gönder
        </Button>
      </div>
    </section>
  );
}

/** Eski soru + insan cevabı ayrıntısı (telefonda alttan, masaüstünde ortada). */
export function SimilarAnswerSheet({ item, onClose, footer }: { item: SimilarAnswer | null; onClose: () => void; footer?: ReactNode }) {
  return (
    <Sheet open={!!item} onClose={onClose} title="Daha önce cevaplanmış soru">
      {item && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-caption font-semibold text-gray">
              {TOPIC_LABELS[item.topic]} · {formatDayMonth(item.answer.createdAt)}
            </span>
            <h2 className="text-title font-bold tracking-title">{item.questionText}</h2>
          </div>
          <HumanAnswerCard answer={item.answer} local={item.local} />
          <span className="inline-flex items-center gap-1.5 text-small text-ink-2">
            <ThumbUpIcon size={14} /> {item.usefulCount} kişi faydalı buldu
          </span>
          <div className="flex flex-col gap-2 sm:flex-row">
            <ButtonLink href={`/profil/${item.local.id}`} variant="secondary">
              Lokalin profilini gör
            </ButtonLink>
            {footer}
          </div>
        </div>
      )}
    </Sheet>
  );
}
