"use client";
import { cityName, districtName, locativeSuffix } from "@lokale/domain";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { personStyle } from "@/lib/person-color";
import { ActiveQuestionCard } from "@/features/question";
import { useMe } from "@/features/session";
import { BigStats, ContactNote } from "./local-profile-card";

const RECENT = 3;

/**
 * Turist modunda kendi profilin: kim olduğun, sorduğun sorular ve sayıları.
 * Lokal profili (yanıt süresi, Local Score) burada gösterilmez; o, lokal modunda açılır.
 */
export function TouristProfile({ actions }: { actions?: ReactNode }) {
  const { user, currentCity } = useMe();
  const mine = useQuery({ queryKey: qk.myQuestionPage("recent"), queryFn: () => getRepository().pageMyQuestions({ limit: RECENT }) });
  const totals = useQuery({ queryKey: qk.myQuestionStats(), queryFn: () => getRepository().getMyQuestionStats() });
  const stats = totals.data;
  const recent = mine.data?.items ?? [];
  const now = cityName(currentCity);
  const home = [cityName(user.homeCity), districtName(user.homeDistrict)].filter(Boolean).join(" · ");

  return (
    <main id="icerik" tabIndex={-1} className="focus:outline-none" style={personStyle(user.color)}>
      <div className="h-[140px] bg-person lg:h-[160px]" />
      <div className="mx-auto flex w-full max-w-[1248px] flex-wrap items-start gap-x-14 gap-y-8 px-4 pb-28 lg:px-6 lg:pb-16">
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-7">
          <div className="-mt-14 flex flex-col gap-2.5 lg:-mt-[60px]">
            <Avatar name={user.name} color={user.color} src={user.avatarUrl} size={112} ring className="lg:h-[120px] lg:w-[120px]" />
            <h1 className="mt-2 text-name-m font-extrabold tracking-heading lg:text-display lg:tracking-display">{user.name}</h1>
            <p className="text-body text-ink-2 lg:text-body-l">
              Turist · şu an {now}
              {locativeSuffix(now)}
            </p>
            <p className="text-small text-gray">Lokal olduğun yer: {home}</p>
            {actions}
          </div>
          {mine.isLoading && <Loading />}
          <ErrorNote error={mine.error} onRetry={() => void mine.refetch()} />
          <ErrorNote error={totals.error} onRetry={() => void totals.refetch()} />
          {stats && (
            <BigStats
              items={[
                { value: String(stats.asked), label: "sorduğun soru" },
                { value: String(stats.answered), label: "cevaplanan" },
                { value: String(stats.waiting), label: "cevap bekleyen" },
              ]}
            />
          )}
          {stats && stats.cities.length > 0 && (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-lead font-bold lg:text-body-l">Soru sorduğun şehirler</h2>
              <div className="flex flex-wrap gap-1.5">
                {stats.cities.map((c) => (
                  <span key={c} className="rounded-control bg-mist px-3 py-1.5 text-small font-medium">
                    {cityName(c)}
                  </span>
                ))}
              </div>
            </section>
          )}
          <ContactNote own className="hidden lg:flex" />
        </div>
        <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-3 lg:pt-8">
          <div className="flex items-end justify-between gap-3 lg:border-b lg:border-ink lg:pb-2.5">
            <h2 className="text-lead font-bold lg:text-h3">Son soruların</h2>
            {mine.data?.nextCursor && (
              <Link href="/sorularim" className="-my-2.5 inline-flex min-h-11 items-center text-small font-bold underline underline-offset-4">
                Tümünü gör
              </Link>
            )}
          </div>
          {mine.data && recent.length === 0 && (
            <EmptyState title="Henüz soru sormadın">
              <p className="mb-4">Gittiğin şehrin yerlisine sor, dakikalar içinde cevap gelsin.</p>
              <ButtonLink href="/sor">Lokale Sor</ButtonLink>
            </EmptyState>
          )}
          {recent.map((s) => (
            <ActiveQuestionCard key={s.question.id} s={s} />
          ))}
          <ContactNote own className="mt-3 lg:hidden" />
        </section>
      </div>
    </main>
  );
}
