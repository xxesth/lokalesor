"use client";
import type { Itinerary } from "@lokale/contracts";
import { cityName } from "@lokale/domain";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { LoadMore } from "@/components/ui/load-more";
import { ErrorNote, Loading, SectionTitle, Sheet, useAnnouncer } from "@/components/ui/misc";
import { useItineraries, useItineraryAction, type ItineraryScope } from "./hooks";
import { ItineraryForm } from "./itinerary-form";

type Dialog = { type: "create" } | { type: "edit" | "delete"; itinerary: Itinerary };

export function ItinerarySection({ scope, canManage = false }: { scope: ItineraryScope; canManage?: boolean }) {
  const list = useItineraries(scope);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [status, announce] = useAnnouncer();
  const write = useItineraryAction(({ type }) => {
    setDialog(null);
    announce(type === "create" ? "Rotan yayımlandı." : type === "edit" ? "Rotan güncellendi." : "Rotan silindi.");
  });
  const title = dialog?.type === "edit" ? "Rotayı düzenle" : dialog?.type === "delete" ? "Rotayı sil" : "Yeni rota";
  function open(next: Dialog) {
    write.reset();
    setDialog(next);
  }
  function close() {
    if (!write.isPending) setDialog(null);
  }

  return (
    <section className="flex flex-col gap-3" id="rotalar">
      {status}
      <SectionTitle action={canManage && <Button size="md" onClick={() => open({ type: "create" })}>Yeni rota</Button>}>
        {"city" in scope ? `${cityName(scope.city)} rotaları` : canManage ? "Rotaların" : "Rotaları"}
      </SectionTitle>
      {list.isLoading && <Loading label="Rotalar yükleniyor…" />}
      <ErrorNote error={list.isFetchNextPageError ? null : list.error} onRetry={() => void list.refetch()} />
      {list.data && !list.items.length && (
        <p className="text-small text-gray">{canManage ? "Henüz bir rota yayımlamadın." : "Henüz rota paylaşılmadı."}</p>
      )}
      {list.items.map((item) => (
        <article key={item.id} className="flex min-w-0 flex-col gap-2 rounded-card border border-line px-4 py-2">
          {"city" in scope ? (
            <Link href={`/profil/${encodeURIComponent(item.author.id)}#rotalar`}
              className="flex min-h-11 items-center gap-2 self-start text-small font-semibold hover:underline">
              <Avatar name={item.author.name} color={item.author.color} src={item.author.avatarUrl} size={24} />
              {item.author.name}
            </Link>
          ) : <span className="pt-2 text-small text-gray">{cityName(item.city)}</span>}
          <details>
            <summary className="min-h-11 cursor-pointer break-words py-2 text-body font-bold">{item.title}</summary>
            <p className="whitespace-pre-wrap break-words pb-3 text-body">{item.text}</p>
          </details>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button variant="text" onClick={() => open({ type: "edit", itinerary: item })} aria-label={`${item.title}: Rotayı düzenle`}>Düzenle</Button>
              <Button variant="text" onClick={() => open({ type: "delete", itinerary: item })} aria-label={`${item.title}: Rotayı sil`}>Sil</Button>
            </div>
          )}
        </article>
      ))}
      <LoadMore list={list} label="Daha fazla rota yükle" />
      {canManage && dialog && (
        <Sheet open onClose={close} title={title}>
          <div className="flex flex-col gap-4">
            <h3 className="text-h3 font-bold">{title}</h3>
            <ErrorNote error={write.error} />
            {dialog.type === "delete" ? (
              <>
                <p className="text-body">“{dialog.itinerary.title}” rotasını silmek istiyor musun?</p>
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={close} disabled={write.isPending}>Vazgeç</Button>
                  <Button onClick={() => write.mutate({ type: "delete", id: dialog.itinerary.id })} disabled={write.isPending}>Rotayı sil</Button>
                </div>
              </>
            ) : (
              <ItineraryForm
                initial={dialog.type === "edit" ? dialog.itinerary : undefined}
                editing={dialog.type === "edit"} pending={write.isPending}
                onSave={(input) => write.mutate(dialog.type === "edit"
                  ? { type: "edit", id: dialog.itinerary.id, input } : { type: "create", input })}
              />
            )}
          </div>
        </Sheet>
      )}
    </section>
  );
}
