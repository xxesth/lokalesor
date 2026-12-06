"use client";
import { cityName, messages } from "@lokale/domain";
import { useState } from "react";
import { LoadMore } from "@/components/ui/load-more";
import { Button } from "@/components/ui/button";
import { ErrorNote, Loading, useAnnouncer } from "@/components/ui/misc";
import { ChevronDownIcon } from "@/components/ui/icons";
import { StatusGlyph } from "@/components/ui/status";
import { useNow } from "@/data/use-now";
import { timeAgo } from "@/lib/format";
import { AnswerForm, answerResultText } from "@/features/answer";
import { QuestionCard } from "@/features/question";
import { useMe } from "@/features/session";
import { useOpenPool } from "./hooks";

/** Gelen kutusunun altında: kimseye atanamayan sorular. Kart açılınca cevap formu yerinde belirir. */
export function PoolSection() {
  const { currentCity } = useMe();
  const pool = useOpenPool();
  const now = useNow();
  const [openId, setOpenId] = useState<string | null>(null);
  const items = pool.items;
  const [status, announce] = useAnnouncer();
  return (
    <section className="flex flex-col gap-4" aria-labelledby="pool-title">
      {status}
      <div className="flex flex-col gap-1 border-b border-line pb-2.5">
        <h2 id="pool-title" className="flex items-center gap-2 text-ui font-bold text-gray">
          <StatusGlyph kind="open_pool" />
          Açık havuz · {cityName(currentCity)}
          {pool.totalCount > 0 && <span className="tabular font-semibold">({pool.totalCount})</span>}
        </h2>
        <p className="text-small text-gray">{messages.poolIntroLocal()}</p>
      </div>
      {pool.isLoading && <Loading />}
      <ErrorNote error={pool.isFetchNextPageError ? null : pool.error} onRetry={() => void pool.refetch()} />
      {pool.data && items.length === 0 && <p className="text-ui text-gray">{messages.poolEmptyLocal()}</p>}
      {items.map((p) => {
        const open = openId === p.question.id;
        return (
          <div key={p.question.id} className="flex flex-col gap-3">
            <QuestionCard
              q={p.question}
              asker={{ name: p.touristName, color: p.touristColor }}
              meta={now ? `havuza düştü · ${timeAgo(p.pooledAt, now)}` : ""}
              action={
                !open && (
                  <button
                    type="button"
                    onClick={() => setOpenId(p.question.id)}
                    aria-label={`${p.touristName} sorusunu cevapla`}
                    className="-my-2.5 ml-auto inline-flex min-h-11 items-center gap-1 text-small font-bold hover:underline hover:underline-offset-4"
                  >
                    Cevapla <ChevronDownIcon size={16} />
                  </button>
                )
              }
            />
            {open && (
              <div className="flex flex-col gap-3 rounded-panel border border-line p-4">
                <AnswerForm
                  item={p}
                  onDone={(r) => {
                    setOpenId(null);
                    announce(answerResultText(r, p.touristName));
                  }}
                />
                <Button variant="text" onClick={() => setOpenId(null)} className="self-center">
                  Vazgeç
                </Button>
              </div>
            )}
          </div>
        );
      })}
      <LoadMore list={pool} label="Daha fazla havuz sorusu yükle" />
    </section>
  );
}
