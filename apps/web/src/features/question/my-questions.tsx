"use client";
import { LoadMore } from "@/components/ui/load-more";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { Page } from "@/components/layout/two-column";
import { useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";
import { MyAnswers } from "./my-answers";
import { useMyQuestions } from "./hooks";
import { ActiveQuestionCard } from "./active-question-card";

function TouristQuestions() {
  const waiting = useMyQuestions("waiting");
  const answered = useMyQuestions("answered");
  return (
    <>
      <AppHeader />
      <Page className="flex max-w-[760px] flex-col gap-6">
        <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-d">Sorularım</h1>
        {(waiting.isLoading || answered.isLoading) && <Loading />}
        <ErrorNote error={waiting.isFetchNextPageError ? null : waiting.error} onRetry={() => void waiting.refetch()} />
        <ErrorNote error={answered.isFetchNextPageError ? null : answered.error} onRetry={() => void answered.refetch()} />
        {waiting.data && answered.data && !waiting.items.length && !answered.items.length && (
          <EmptyState title="Henüz soru sormadın">
            <p className="mb-4">Gittiğin şehrin yerlisine sor, dakikalar içinde cevap gelsin.</p>
            <ButtonLink href="/sor">Lokale Sor</ButtonLink>
          </EmptyState>
        )}
        {waiting.items.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-ui font-bold text-gray">Bekleyenler</h2>
            {waiting.items.map((s) => <ActiveQuestionCard key={s.question.id} s={s} />)}
            <LoadMore list={waiting} label="Daha fazla bekleyen soru yükle" />
          </section>
        )}
        {answered.items.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-ui font-bold text-gray">Geçmiş</h2>
            {answered.items.map((s) => <ActiveQuestionCard key={s.question.id} s={s} />)}
            <LoadMore list={answered} label="Daha eski soruları yükle" />
          </section>
        )}
      </Page>
    </>
  );
}

/** Turistte sorduklarım, lokalde verdiğim cevaplar. */
export function MyQuestions() {
  const { role } = useSession();
  return role === "local" ? <MyAnswers /> : <TouristQuestions />;
}
