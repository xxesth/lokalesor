"use client";
import { FlowHeader } from "@/components/layout/flow-header";
import { Page } from "@/components/layout/two-column";
import { MarkAllReadButton, NotificationList } from "@/features/notifications";
import { useSession } from "@/features/session";
import { AppHeader } from "@/features/shell";

export function NotificationsPage() {
  const { role } = useSession();
  return (
    <>
      <AppHeader hideOnMobile />
      <FlowHeader backHref={role === "local" ? "/lokal/gelen-kutusu" : "/ana-sayfa"} title="Bildirimler" right={<MarkAllReadButton />} />
      <Page flush className="max-w-[640px]">
        {/* Telefonda başlık ve düğme FlowHeader'da; h1 ekran okuyucu için yine burada. */}
        <div className="lg:mb-2 lg:flex lg:items-center lg:justify-between">
          <h1 className="sr-only lg:not-sr-only lg:text-h1-l lg:font-extrabold lg:tracking-heading">Bildirimler</h1>
          <MarkAllReadButton className="hidden lg:block" />
        </div>
        <NotificationList />
      </Page>
    </>
  );
}
