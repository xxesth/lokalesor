"use client";
import { LoadMore } from "@/components/ui/load-more";
import { useCursorList } from "@/data/use-cursor-list";
import { EmptyState, ErrorNote, Loading } from "@/components/ui/misc";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { getRepository } from "@/data";
import { qk } from "@/data/query-keys";
import { AppHeader } from "@/features/shell";
import { MyAnswerList } from "./my-answer-list";

/** Lokalin cevapları: arşive ekle / arşivden kaldır, cevap metnini düzenle. */
export function MyArchivePage() {
  const list = useCursorList(qk.myArchive(), (cursor) => getRepository().pageMyArchive({ cursor }));
  return (
    <>
      <AppHeader hideOnMobile />
      <FlowHeader backHref="/lokal/gelen-kutusu" title="Soru arşivim" />
      <Page className="flex max-w-[760px] flex-col gap-4">
        <h1 className="sr-only lg:not-sr-only text-h1-d font-extrabold tracking-display">Soru arşivim</h1>
        {list.isLoading && <Loading />}
        <ErrorNote error={list.isFetchNextPageError ? null : list.error} onRetry={() => void list.refetch()} />
        {list.data && list.items.length === 0 && <EmptyState title="Henüz cevabın yok" />}
        {list.items.length > 0 && <MyAnswerList items={list.items} />}
        <LoadMore list={list} label="Daha eski cevapları yükle" />
      </Page>
    </>
  );
}
