"use client";
import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { Page } from "@/components/layout/two-column";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { MyAnswerList } from "@/features/archive";
import { AppHeader } from "@/features/shell";

/** Lokal modunda "Cevaplarım" sekmesi: verdiğin cevaplar; soruya git, düzenle, arşive ekle/kaldır. */
export function MyAnswers() {
  const list = useQuery({ queryKey: qk.myArchive(), queryFn: () => getRepository().listMyArchive() });
  return (
    <>
      <AppHeader />
      <Page className="flex max-w-[760px] flex-col gap-6">
        <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-d">Cevaplarım</h1>
        {list.isLoading && <Loading />}
        <ErrorNote error={list.error} onRetry={() => void list.refetch()} />
        {list.data?.length === 0 && <EmptyState title="Henüz cevap vermedin">Gelen kutundaki soruları cevapladıkça burada birikir.</EmptyState>}
        {list.data && list.data.length > 0 && <MyAnswerList items={list.data} linkToQuestion />}
      </Page>
    </>
  );
}
