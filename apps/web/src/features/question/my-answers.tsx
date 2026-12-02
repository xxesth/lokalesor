"use client";
import { LoadMore } from "@/components/ui/load-more";
import { useCursorList } from "@/data/use-cursor-list";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { Page } from "@/components/layout/two-column";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { MyAnswerList } from "@/features/archive";
import { AppHeader } from "@/features/shell";

/** Lokal modunda "Cevaplarım" sekmesi: verdiğin cevaplar; soruya git, düzenle, arşive ekle/kaldır. */
export function MyAnswers() {
  const list = useCursorList(qk.myArchive(), (cursor) => getRepository().pageMyArchive({ cursor }));
  return (
    <>
      <AppHeader />
      <Page className="flex max-w-[760px] flex-col gap-6">
        <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-d">Cevaplarım</h1>
        {list.isLoading && <Loading />}
        <ErrorNote error={list.isFetchNextPageError ? null : list.error} onRetry={() => void list.refetch()} />
        {list.data && list.items.length === 0 && <EmptyState title="Henüz cevap vermedin">Gelen kutundaki soruları cevapladıkça burada birikir.</EmptyState>}
        {list.items.length > 0 && <MyAnswerList items={list.items} linkToQuestion />}
        <LoadMore list={list} label="Daha eski cevapları yükle" />
      </Page>
    </>
  );
}
