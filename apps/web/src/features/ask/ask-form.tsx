"use client";
import { askQuestionInput, type Budget, type DistrictId, type Id, type QuestionSummary, type Topic } from "@lokale/contracts";
import { CITIES, districtName, locativeSuffix, messages } from "@lokale/domain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { BudgetSegment, TopicChips } from "@/components/ui/chip";
import { CitySelector } from "@/components/layout/city-selector";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { ErrorNote, FieldLabel, Select, Textarea } from "@/components/ui/misc";
import { cn } from "@/lib/cn";
import { SystemSquareIcon } from "@/components/ui/icons";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { DuplicateNote, SimilarAnswerSheet, SimilarAnswersPanel } from "./similar-panel";
import { useMe, useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

function useSimilarAnswers(text: string) {
  const { currentCity } = useMe();
  const q = useDebounced(text.trim(), 400);
  const res = useQuery({
    queryKey: qk.similar(currentCity, q),
    queryFn: () => getRepository().findSimilarAnswers({ city: currentCity, text: q }),
    enabled: q.length >= 12,
  });
  return { query: q, items: res.data?.items, duplicate: res.data?.duplicate ?? null };
}

/**
 * Ekran değişince başlık odak alır, ekran okuyucu yeni durumu hemen okur.
 * (Sonradan eklenen canlı bölgeleri okuyucuların çoğu duyurmuyor.)
 */
function FocusHeading({ className, children }: { className: string; children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <h1 ref={ref} tabIndex={-1} className={cn(className, "focus:outline-none")}>
      {children}
    </h1>
  );
}

/** Gönderimden sonra iki ara durum: aranıyor → iletildi. */
function AskProgress({ result }: { result: QuestionSummary | null }) {
  const router = useRouter();
  const a = result?.currentAssignment ?? null;
  useEffect(() => {
    if (!result) return;
    const id = setTimeout(() => router.push(`/soru/${result.question.id}`), 2600);
    return () => clearTimeout(id);
  }, [result, router]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6 px-4 text-center">
      {!result && (
        <>
          <span className="flex gap-1.5" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span key={i} className="h-3 w-3 animate-bounce rounded-full bg-ink" style={{ animationDelay: `${i * 120}ms` }} />
            ))}
          </span>
          <FocusHeading className="text-title font-bold tracking-title">Senin için uygun lokali arıyoruz…</FocusHeading>
          <p className="text-ui text-gray">Şehir, semt ve konuya bakıyoruz.</p>
        </>
      )}
      {result && a && (
        <>
          <Avatar name={a.local.name} color={a.local.color} src={a.local.avatarUrl} size={88} />
          <FocusHeading className="text-h1-m font-extrabold tracking-heading">Sorun {messages.dative(a.local.name)} iletildi</FocusHeading>
          <p className="flex max-w-sm items-start gap-2 text-left text-ui text-ink-2">
            <SystemSquareIcon className="mt-1 shrink-0" />
            {districtName(a.local.homeDistrict)} lokali. Cevap gelmezse sorun otomatik olarak sıradakine geçer.
          </p>
          <Link href={`/soru/${result.question.id}`} className="text-ui font-bold underline underline-offset-4">
            Soruyu takip et
          </Link>
        </>
      )}
      {result && !a && (
        <>
          <FocusHeading className="text-title font-bold">Şu an müsait lokal bulamadık</FocusHeading>
          <p className="text-ui text-gray">Sorun açık havuzda; ilk cevap veren lokal sana dönecek.</p>
        </>
      )}
    </div>
  );
}

export function AskForm() {
  const { currentCity } = useMe();
  const { setCity } = useSession();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [text, setText] = useState(params.get("metin") ?? "");
  const [topic, setTopic] = useState<Topic | null>(null);
  const [budget, setBudget] = useState<Budget>("low");
  const [district, setDistrict] = useState<DistrictId | "">("");
  const [dismissed, setDismissed] = useState(false);
  const [enough, setEnough] = useState(false);
  const [showProgress, setShowProgress] = useState(false);
  const [result, setResult] = useState<QuestionSummary | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  /** "Bu soru daha önce soruldu" gösterildi mi, turist "yine de gönder" dedi mi */
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [duplicateAck, setDuplicateAck] = useState(false);
  const [openAnswerId, setOpenAnswerId] = useState<Id | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const topicRef = useRef<HTMLDivElement>(null);
  const similar = useSimilarAnswers(text);
  const openAnswer =
    [...(similar.items ?? []), ...(similar.duplicate ? [similar.duplicate] : [])].find((a) => a.answer.id === openAnswerId) ?? null;
  const districts = CITIES.find((c) => c.id === currentCity)?.districts ?? [];

  const ask = useMutation({
    mutationFn: () =>
      getRepository().askQuestion({ city: currentCity, district: district || null, text, topic: topic!, budget }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: qk.myQuestions() });
      // "aranıyor" ara durumu kısa da olsa görünsün
      setTimeout(() => setResult(r), 1200);
    },
    onError: () => setShowProgress(false),
  });

  /** Eksik alan varsa butonu kilitlemek yerine ne eksik olduğunu söyle ve oraya götür. */
  function trySubmit(ackDuplicate = duplicateAck) {
    if (text.trim().length < 10) {
      setFormError("Sorunu biraz daha aç: en az 10 karakter yaz.");
      textRef.current?.focus();
      return;
    }
    if (!topic) {
      setFormError("Bir konu seç, sorunu doğru lokale yönlendirelim.");
      topicRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      topicRef.current?.querySelector("button")?.focus({ preventScroll: true });
      return;
    }
    setFormError(null);
    if (similar.duplicate && !ackDuplicate) {
      setShowDuplicate(true);
      return;
    }
    setShowProgress(true);
    ask.mutate();
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    trySubmit();
  }

  if (showProgress) {
    return (
      <>
        <AppHeader hideOnMobile />
        <AskProgress result={result} />
      </>
    );
  }

  if (enough) {
    return (
      <>
        <AppHeader hideOnMobile />
        <FlowHeader backHref="/ana-sayfa" title="Lokale sor" />
        <Page className="flex max-w-[640px] flex-col items-center gap-4 py-16 text-center">
          <FocusHeading className="text-title font-bold">Harika, iyi gezmeler!</FocusHeading>
          <p className="text-ui text-gray">Lokaller arşive eklediği cevaplarla sana zaman kazandırdı.</p>
          <ButtonLink href="/ana-sayfa">Ana sayfaya dön</ButtonLink>
        </Page>
      </>
    );
  }

  const where = district ? districtName(district) : null;
  const similarPanel = !dismissed && (
    <SimilarAnswersPanel
      items={similar.items}
      question={similar.query}
      onOpen={setOpenAnswerId}
      onEnough={() => setEnough(true)}
      onDismiss={() => {
        // Benzerleri gördü ve yine de sormak istiyor: yinelenen uyarısını tekrar göstermeyelim.
        setDismissed(true);
        setDuplicateAck(true);
        trySubmit(true);
      }}
    />
  );
  return (
    <>
      <AppHeader hideOnMobile />
      <FlowHeader backHref="/ana-sayfa" title="Lokale sor" />
      <Page>
        <h1 className="mb-6 sr-only lg:not-sr-only text-h1-d font-extrabold tracking-display">Lokale sor</h1>
        {/* Masaüstü: solda form, sağda "Benzer sorular cevaplanmış" paneli (referans: 3-sor-masaustu). */}
        <div className="flex flex-wrap items-start gap-x-14 gap-y-6">
        <form onSubmit={submit} className="flex min-w-0 flex-[1_1_520px] flex-col gap-6 lg:max-w-[752px]">
          <div className="flex items-center justify-between gap-3 rounded-panel bg-mist px-4 py-3 lg:justify-start lg:bg-transparent lg:p-0">
            <span className="text-caption font-semibold text-gray lg:text-body lg:font-normal">Şehir</span>
            <CitySelector size="m" value={currentCity} onChange={(c) => void setCity(c)} />
          </div>

          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="q-text" className="lg:text-body">Sorun</FieldLabel>
            <Textarea
              ref={textRef}
              id="q-text"
              rows={3}
              maxLength={askQuestionInput.shape.text.maxLength ?? undefined}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setDismissed(false);
                setShowDuplicate(false);
                setDuplicateAck(false);
              }}
              placeholder="Ör. Kadıköy'de öğrenci bütçesine uygun, turistik olmayan bir akşam yemeği yeri?"
              className="border-ink"
            />
            <p role="status" className="sr-only">
              {!dismissed && similar.items?.length ? `Arşivde ${similar.items.length} benzer cevap var. Göndermeden önce bakabilirsin.` : ""}
            </p>
          </div>

          <div className="empty:hidden lg:hidden">{similarPanel}</div>

          <div ref={topicRef} className="flex scroll-mt-24 flex-col gap-2">
            <FieldLabel className="lg:text-body">Konu</FieldLabel>
            <TopicChips
              value={topic}
              onChange={(t) => {
                setTopic(t);
                setFormError(null);
              }}
            />
          </div>

          <div className="grid grid-cols-[auto_1fr] items-end gap-4 lg:grid-cols-[auto_300px] lg:justify-start lg:gap-8">
            <div className="flex flex-col gap-2">
              <FieldLabel className="lg:text-body">Bütçe</FieldLabel>
              <BudgetSegment value={budget} onChange={setBudget} />
            </div>
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="q-district" hint="isteğe bağlı" className="lg:text-body">
                Semt
              </FieldLabel>
              <Select id="q-district" value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="">Fark etmez</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {showDuplicate && similar.duplicate && (
            <DuplicateNote
              dup={similar.duplicate}
              sending={ask.isPending}
              onOpen={() => setOpenAnswerId(similar.duplicate!.answer.id)}
              onSendAnyway={() => {
                setDuplicateAck(true);
                setShowDuplicate(false);
                trySubmit(true);
              }}
            />
          )}
          <ErrorNote error={ask.error ?? (formError ? new Error(formError) : null)} />
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:gap-4 lg:border-t lg:border-line lg:pt-6">
            <Button type="submit" disabled={ask.isPending} className="w-full lg:w-auto lg:shrink-0 lg:px-8">
              Lokale gönder
            </Button>
            <p className="text-center text-small text-gray lg:text-left">
              {!topic
                ? "Göndermek için bir konu seç."
                : `Sorun ${where ? `${where}${locativeSuffix(where)}` : "bu şehirde"} yaşayan bir lokale gider. Cevap gelmezse otomatik olarak sıradakine geçer.`}
            </p>
          </div>
        </form>
        <aside className="hidden min-w-0 flex-[0_1_400px] empty:hidden lg:block">{similarPanel}</aside>
        </div>
        <SimilarAnswerSheet
          item={openAnswer}
          onClose={() => setOpenAnswerId(null)}
          footer={
            <Button
              onClick={() => {
                setOpenAnswerId(null);
                setEnough(true);
              }}
            >
              Bu yeterli
            </Button>
          }
        />
      </Page>
    </>
  );
}
