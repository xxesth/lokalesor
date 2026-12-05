"use client";
import type { AssignmentWithLocal, Id } from "@lokale/contracts";
import { cityName, districtName, formatEta, genitive, locativeSuffix, messages } from "@lokale/domain";
import { useState } from "react";
import { Countdown, ProgressLine } from "@/components/ui/countdown";
import { BackLink, FlowHeader } from "@/components/layout/flow-header";
import { Page, TwoColumn } from "@/components/layout/two-column";
import { Avatar } from "@/components/ui/avatar";
import { ErrorNote, Loading, Sheet } from "@/components/ui/misc";
import { StatusLabel, statusOf } from "@/components/ui/status";
import { formatRelative, minutesBetween } from "@/lib/format";
import { useNow } from "@/data/use-now";
import { LocalProfileCompact, useLocalProfile } from "@/features/profile";
import { RatingBox, ReportForm } from "@/features/rating";
import { useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";
import { AutoMessage } from "./auto-message";
import { useQuestionThread } from "./hooks";
import { HumanAnswerCard } from "./human-answer-card";
import { QuestionCard } from "./question-card";
import { QuestionJourneyBar, QuestionJourneyList } from "./question-journey";

/** Telefon (4-detay-bekliyor): soruyu tutan lokal, yanında büyük geri sayım. */
function CurrentLocalRow({ a }: { a: AssignmentWithLocal }) {
  const meta = [districtName(a.local.homeDistrict), formatEta(a.local.medianResponseMinutes)].filter(Boolean).join(" · ");
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar name={a.local.name} color={a.local.color} src={a.local.avatarUrl} size={40} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-ui font-bold">
            {a.local.name}
            {locativeSuffix(a.local.name)}
          </span>
          {meta && <span className="truncate text-meta text-gray">{meta}</span>}
        </span>
      </span>
      <Countdown deadline={a.deadline} assignedAt={a.assignedAt} size="l" className="shrink-0" />
    </div>
  );
}

/** En önemli ekran: durum çubuğu, otomatik mesajlar, insan cevabı, değerlendirme. Sayfa yenilenmeden güncellenir. */
export function QuestionDetail({ id }: { id: Id }) {
  const thread = useQuestionThread(id);
  const { session, role } = useSession();
  const now = useNow();
  const [sheet, setSheet] = useState(false);
  const [report, setReport] = useState<Id | null>(null);

  const t = thread.data;
  const answerItem = t?.items.find((i) => i.type === "answer");
  const featuredLocalId = answerItem?.type === "answer" ? answerItem.local.id : (t?.currentAssignment?.localId ?? t?.assignments.at(-1)?.localId ?? null);
  const profile = useLocalProfile(featuredLocalId);
  const isAsker = t && session?.user.id === t.question.touristId;
  const kind = t ? statusOf(t.question.status) : "delivered";
  const current = t?.currentAssignment ?? null;
  // Telefonda üst çubukta "Lokalde · Nevin": dar alan, sadece ilk ad.
  const headerSuffix = kind === "with_local" && current ? ` · ${current.local.name.split(" ")[0]}` : undefined;

  return (
    <>
      <AppHeader hideOnMobile />
      <FlowHeader backHref="/sorularim" title="Sorun" right={t && <StatusLabel kind={kind} suffix={headerSuffix} className="text-small font-semibold" />} />
      <Page>
        <h1 className="sr-only">Sorun</h1>
        {thread.isLoading && <Loading />}
        <ErrorNote error={thread.error} onRetry={() => void thread.refetch()} />
        {t && (
          <TwoColumn
            main={
              <>
                <BackLink href="/sorularim">{role === "local" ? "Cevaplarım" : "Sorularım"}</BackLink>
                <QuestionCard
                  q={t.question}
                  asker={t.asker}
                  meta={now ? formatRelative(t.question.createdAt, now) : ""}
                  right={<span className="hidden lg:block"><StatusLabel kind={kind} className="text-ui font-bold" /></span>}
                  large
                />
                <div className="flex flex-col gap-3 lg:hidden">
                  {current && <CurrentLocalRow a={current} />}
                  <QuestionJourneyBar q={t.question} assignments={t.assignments} />
                </div>

                {t.question.status === "open_pool" && (
                  <section className="flex flex-col gap-2 rounded-panel border border-dashed border-line-strong p-4">
                    <StatusLabel kind="open_pool" />
                    <p className="text-ui text-ink-2">{messages.poolNoticeTourist(cityName(t.question.city))}</p>
                  </section>
                )}

                {t.currentAssignment && (
                  <section className="hidden flex-col gap-2 rounded-panel border border-line p-4 lg:flex">
                    <div className="flex items-center gap-2 text-small">
                      <Avatar name={t.currentAssignment.local.name} color={t.currentAssignment.local.color} src={t.currentAssignment.local.avatarUrl} size={24} />
                      <span>
                        Soru şu an <b>{t.currentAssignment.local.name}</b> lokalinde
                      </span>
                    </div>
                    <Countdown deadline={t.currentAssignment.deadline} assignedAt={t.currentAssignment.assignedAt} size="l" />
                    <ProgressLine assignedAt={t.currentAssignment.assignedAt} deadline={t.currentAssignment.deadline} color={t.currentAssignment.local.color} />
                    <p className="text-meta text-gray">Süre dolarsa sorun otomatik olarak sıradaki lokale geçer.</p>
                  </section>
                )}

                <div className="flex flex-col gap-3.5 border-t border-line pt-5" aria-live="polite">
                  {t.items.map((i) =>
                    i.type === "system" ? (
                      <AutoMessage key={i.message.id} m={i.message} />
                    ) : (
                      <HumanAnswerCard
                        key={i.answer.id}
                        answer={i.answer}
                        local={i.local}
                        likes={i}
                        responseMinutes={(() => {
                          const a = t.assignments.find((x) => x.localId === i.local.id && x.status === "answered");
                          return a?.resolvedAt ? minutesBetween(a.assignedAt, a.resolvedAt) : undefined;
                        })()}
                        action={
                          <button type="button" onClick={() => setSheet(true)} className="inline-flex min-h-11 min-w-11 items-center justify-center text-meta font-bold underline underline-offset-4 lg:hidden">
                            Profil
                          </button>
                        }
                      />
                    ),
                  )}
                </div>

                {isAsker && current && (
                  <section className="flex flex-col gap-1 rounded-panel border border-dashed border-line-strong px-4 py-3.5 lg:hidden">
                    <h2 className="text-ui font-bold">{genitive(current.local.name)} cevabı burada görünecek.</h2>
                    <p className="text-small text-gray">Süre dolarsa sorun otomatik olarak sıradaki lokale geçer. Cevap gelince sana bildirim göndereceğiz.</p>
                  </section>
                )}

                {isAsker && answerItem?.type === "answer" && (
                  <RatingBox
                    answer={answerItem.answer}
                    local={answerItem.local}
                    localScore={profile.data?.stats.localScore ?? null}
                    existing={t.myRating}
                    onReport={() => setReport(answerItem.answer.id)}
                  />
                )}
              </>
            }
            side={
              <div className="hidden flex-col gap-5 lg:flex">
                {profile.data && <LocalProfileCompact p={profile.data} />}
                <QuestionJourneyList q={t.question} assignments={t.assignments} />
              </div>
            }
          />
        )}
      </Page>
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Lokal profili">
        {profile.data && <LocalProfileCompact p={profile.data} />}
      </Sheet>
      <Sheet open={!!report} onClose={() => setReport(null)} title="Şikâyet et">
        {report && <ReportForm answerId={report} author={answerItem?.type === "answer" ? { id: answerItem.local.id, name: answerItem.local.name } : undefined} onDone={() => setReport(null)} />}
      </Sheet>
    </>
  );
}
