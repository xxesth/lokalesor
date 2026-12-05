"use client";
import type { Answer, PersonColor, Rating } from "@lokale/contracts";
import { genitive } from "@lokale/domain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { CheckIcon, ThumbDownIcon, ThumbUpIcon } from "@/components/ui/icons";
import { ErrorNote } from "@/components/ui/misc";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { cn } from "@/lib/cn";

type Key = "useful" | "upToDate" | "trustworthy";
const CRITERIA: { key: Key; label: string }[] = [
  { key: "useful", label: "Faydalı mı?" },
  { key: "upToDate", label: "Güncel mi?" },
  { key: "trustworthy", label: "Güvenilir mi?" },
];

function Thumb({ up, pressed, label, onClick }: { up: boolean; pressed: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={`${label} ${up ? "evet" : "hayır"}`}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex h-11 w-11 items-center justify-center rounded-control border",
        pressed ? "border-ink bg-ink text-paper" : "border-line-strong bg-paper text-ink hover:border-ink",
      )}
    >
      {up ? <ThumbUpIcon /> : <ThumbDownIcon />}
    </button>
  );
}

const VERDICT_LABELS: Record<Key, string> = { useful: "Faydalı", upToDate: "Güncel", trustworthy: "Güvenilir" };
const verdict = (x: boolean | null) => (x === null ? "Boş bıraktın" : x ? "Evet" : "Hayır");

/** Değerlendirme sonrası (4-detay-tesekkur): verdiğin cevaplar ve lokalin güncel puanı. */
function Thanks({ local, rating, score }: { local: { name: string; color: PersonColor; avatarUrl: string | null }; rating: Record<Key, boolean | null>; score: number | null }) {
  const first = local.name.split(" ")[0] ?? local.name;
  return (
    <div className="flex flex-col gap-4">
      <section aria-live="polite" className="flex flex-col gap-4.5 rounded-panel bg-mist px-4.5 py-5.5">
        <div className="flex items-center gap-3.5">
          <span className="relative shrink-0">
            <Avatar name={local.name} color={local.color} src={local.avatarUrl} size={56} />
            <span aria-hidden className="absolute -bottom-1 -right-1.5 inline-flex h-6.5 w-6.5 items-center justify-center rounded-full bg-ink text-paper ring-3 ring-mist">
              <CheckIcon />
            </span>
          </span>
          <span className="flex flex-col gap-0.5">
            <h2 className="text-h3 font-extrabold tracking-title">Teşekkürler!</h2>
            <span className="text-ui text-ink-2">{genitive(first)} Local Score&apos;una katkı sağladın.</span>
          </span>
        </div>
        <dl className="flex flex-col gap-2 border-t border-line pt-3.5 text-ui">
          {CRITERIA.map((c) => (
            <div key={c.key} className="flex justify-between gap-3">
              <dt>{VERDICT_LABELS[c.key]}</dt>
              <dd className={rating[c.key] === null ? "text-gray" : "font-bold"}>{verdict(rating[c.key])}</dd>
            </div>
          ))}
        </dl>
        {score !== null && (
          <div className="flex items-end justify-between gap-3 border-t border-line pt-3.5">
            <span className="text-small text-ink-2">{genitive(first)} Local Score&apos;u</span>
            <span className="tabular text-num-m font-bold tracking-title">{score}</span>
          </div>
        )}
      </section>
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center lg:gap-6">
        <ButtonLink href="/sor" className="w-full lg:w-auto">
          Yeni soru sor
        </ButtonLink>
        <ButtonLink href="/ana-sayfa" variant="text" className="w-full lg:w-auto">
          Ana sayfaya dön
        </ButtonLink>
      </div>
    </div>
  );
}

/** 3 ölçüt × evet/hayır, her biri boş bırakılabilir (README Davranış). */
export function RatingBox({
  answer,
  local,
  localScore,
  existing,
  onReport,
}: {
  answer: Answer;
  local: { name: string; color: PersonColor; avatarUrl: string | null };
  /** profilden gelen güncel puan; değerlendirme yeni gönderildiyse sunucunun döndürdüğü kullanılır */
  localScore: number | null;
  existing: Rating | null;
  onReport: () => void;
}) {
  const qc = useQueryClient();
  const [v, setV] = useState<Record<Key, boolean | null>>({ useful: null, upToDate: null, trustworthy: null });
  const [score, setScore] = useState<number | null>(null);
  const rate = useMutation({
    mutationFn: () => getRepository().rateAnswer({ answerId: answer.id, ...v }),
    onSuccess: (r) => {
      setScore(r.localScore);
      void qc.invalidateQueries({ queryKey: qk.thread(answer.questionId) });
      void qc.invalidateQueries({ queryKey: qk.profile(answer.localId) });
      void qc.invalidateQueries({ queryKey: qk.popularLists() });
      void qc.invalidateQueries({ queryKey: qk.similarLists() });
    },
  });

  if (existing || rate.isSuccess) {
    const given = rate.isSuccess ? v : { useful: existing!.useful, upToDate: existing!.upToDate, trustworthy: existing!.trustworthy };
    return <Thanks local={local} rating={given} score={rate.isSuccess ? score : localScore} />;
  }

  const any = Object.values(v).some((x) => x !== null);
  return (
    <section aria-label="Değerlendirme" className="flex flex-col gap-1 rounded-panel border-[1.5px] border-ink p-4 lg:p-5">
      <span className="pb-1.5 text-body font-bold">Cevabı değerlendir</span>
      {/* Üç ölçüt yan yana ancak geniş ekranda sığıyor (1024'te soru sütunu ~590 px); altında alt alta. */}
      <div className="flex flex-col xl:grid xl:grid-cols-3 xl:gap-3">
        {CRITERIA.map((c) => (
          <div key={c.key} className="flex items-center justify-between gap-3 border-b border-line py-1.5 xl:rounded-card xl:border xl:px-3 xl:py-2">
            <span className="whitespace-nowrap text-ui">{c.label}</span>
            <div className="flex gap-1.5">
              <Thumb up label={c.label} pressed={v[c.key] === true} onClick={() => setV((o) => ({ ...o, [c.key]: o[c.key] === true ? null : true }))} />
              <Thumb up={false} label={c.label} pressed={v[c.key] === false} onClick={() => setV((o) => ({ ...o, [c.key]: o[c.key] === false ? null : false }))} />
            </div>
          </div>
        ))}
      </div>
      <ErrorNote error={rate.error} />
      <div className="mt-3 flex items-center justify-between">
        <Button onClick={() => rate.mutate()} disabled={!any || rate.isPending}>
          Gönder
        </Button>
        <button type="button" onClick={onReport} className="h-11 text-meta text-gray underline underline-offset-4">
          Şikâyet et
        </button>
      </div>
    </section>
  );
}
