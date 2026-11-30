"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BellIcon } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { MarkAllReadButton, NotificationList } from "./notification-list";

const POPOVER_LIMIT = 4;
import { useNotifications } from "./use-notifications";

function Count({ n }: { n: number }) {
  if (n === 0) return null;
  return (
    <span className="absolute -right-0.5 -top-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-nar px-1 text-micro font-bold text-paper ring-2 ring-paper">
      {n > 9 ? "9+" : n}
    </span>
  );
}

/** Telefonda /bildirimler sayfasına gider, masaüstünde açılır kutu. */
export function NotificationBell() {
  const { unread } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const label = unread ? `Bildirimler, ${unread} okunmamış` : "Bildirimler";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Link href="/bildirimler" aria-label={label} className="relative inline-flex h-11 w-11 items-center justify-center lg:hidden">
        <BellIcon />
        <Count n={unread} />
      </Link>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn("relative hidden h-11 w-11 items-center justify-center rounded-control lg:inline-flex", open && "bg-mist")}
      >
        <BellIcon />
        <Count n={unread} />
      </button>
      {open && (
        <section aria-label="Bildirimler" className="absolute right-0 top-12 z-40 flex max-h-[70vh] w-[400px] flex-col overflow-hidden rounded-panel border border-line-strong bg-paper shadow-pop">
          <div className="flex items-center justify-between border-b border-line py-1 pl-4 pr-3">
            <h2 className="text-body font-bold">Bildirimler</h2>
            <MarkAllReadButton />
          </div>
          <div className="min-h-0 overflow-y-auto">
            <NotificationList variant="popover" limit={POPOVER_LIMIT} onNavigate={() => setOpen(false)} />
          </div>
          <Link href="/bildirimler" onClick={() => setOpen(false)} className="flex min-h-12 items-center justify-center border-t border-line text-small font-bold underline underline-offset-4">
            Tüm bildirimleri gör
          </Link>
        </section>
      )}
    </div>
  );
}
