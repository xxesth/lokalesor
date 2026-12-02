"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSession } from "@/features/session";
import { Logo } from "@/features/shell";

/** Giriş ve kayıt ekranlarının ortak düzeni: üstte logo, solda başlık, sağda form. */
export function AuthShell({ title, intro, aside, children }: { title: string; intro: ReactNode; aside: { text: string; href: string; label: string }; children: ReactNode }) {
  const { session, role } = useSession();
  const router = useRouter();
  // Oturum açıksa form gereksiz: uygulamaya geç.
  useEffect(() => {
    if (session) router.replace(role === "local" ? "/lokal/gelen-kutusu" : "/ana-sayfa");
  }, [router, role, session]);

  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-3.5 lg:px-6">
          <Logo />
          <span className="text-small text-gray">
            {aside.text}{" "}
            <Link href={aside.href} className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">
              {aside.label}
            </Link>
          </span>
        </div>
      </header>
      <main id="icerik" tabIndex={-1} className="mx-auto flex w-full max-w-[1248px] flex-col gap-8 px-4 py-10 focus:outline-none lg:flex-row lg:items-start lg:gap-14 lg:px-6 lg:py-16">
        <div className="flex flex-col gap-5 lg:w-[340px] lg:shrink-0">
          <h1 className="text-question-l leading-8.5 font-extrabold tracking-heading lg:text-display lg:leading-13.5 lg:tracking-display">{title}</h1>
          <div className="text-ui text-ink-2 lg:text-lead lg:leading-6.5">{intro}</div>
        </div>
        <div className="flex w-full min-w-0 max-w-[520px] flex-col gap-6 lg:rounded-card lg:border lg:border-line lg:p-8">{children}</div>
      </main>
    </>
  );
}

/** Alan altı hata: siyah, kalın (nar sadece aciliyet için, kural 9). */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-small font-semibold text-ink">
      {message}
    </p>
  );
}

/** Formlar henüz arka uca bağlı değil (sözleşme talebi bekliyor). Geçerli gönderimde bu not çıkar. */
export function NotConnectedNote({ action }: { action: string }) {
  return (
    <div role="status" className="flex flex-col gap-2 rounded-panel bg-mist p-4 text-small text-ink-2">
      <p>
        <b className="text-ink">{action} henüz açılmadı.</b> Hesaplar arka uca bağlanınca buradan devam edebileceksin.
      </p>
      <Link href="/demo" className="inline-flex min-h-11 items-center self-start font-bold text-ink underline underline-offset-4">
        Şimdilik demo hesabıyla dene
      </Link>
    </div>
  );
}

/** Şifre alanının yanındaki göster/gizle düğmesi. */
export function RevealButton({ shown, onToggle }: { shown: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={shown}
      className="absolute inset-y-0 right-0 inline-flex min-w-11 items-center justify-center px-3.5 text-small font-bold text-ink-2 hover:text-ink"
    >
      {shown ? "Gizle" : "Göster"}
      <span className="sr-only"> şifreyi</span>
    </button>
  );
}
