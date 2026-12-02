"use client";
import { Button } from "./button";
import { ErrorNote } from "./misc";

type PageControls = {
  error: Error | null;
  fetchNextPage: () => Promise<unknown>;
  hasNextPage: boolean;
  isFetching: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
};

export function LoadMore({ list, label }: { list: PageControls; label: string }) {
  if (!list.hasNextPage) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      <ErrorNote error={list.isFetchNextPageError ? list.error : null} />
      <Button variant="secondary" disabled={list.isFetching} onClick={() => void list.fetchNextPage()}>
        {list.isFetchingNextPage ? "Yükleniyor…" : label}
      </Button>
    </div>
  );
}
