"use client";
import { isRepoError } from "@lokale/contracts";
import { useCallback, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode, type SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { CloseIcon } from "./icons";

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-3 border-b border-ink pb-2.5">
      <h2 className="text-body-l font-bold lg:text-h2">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ icon, title, children }: { icon?: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      {icon}
      <p className="text-body-l font-bold">{title}</p>
      {children && <div className="max-w-sm text-small text-gray">{children}</div>}
    </div>
  );
}

/**
 * `maxLength` verilirse fazlası yazılamaz; sınırın %80'ine gelince altta "123/500" sayacı çıkar
 * (sınırı sunucu şemasından al: `askQuestionInput.shape.text.maxLength`).
 */
export function Textarea({ className, maxLength, ref, ...p }: ComponentProps<"textarea">) {
  const counterId = useId();
  const length = typeof p.value === "string" ? p.value.length : 0;
  const showCount = maxLength !== undefined && length >= maxLength * 0.8;
  const area = (
    <textarea
      {...p}
      ref={ref}
      maxLength={maxLength}
      aria-describedby={showCount ? cn(p["aria-describedby"], counterId) : p["aria-describedby"]}
      className={cn(
        "w-full resize-none rounded-control border border-line-strong bg-paper px-3.5 py-3 text-body placeholder:text-gray focus:border-ink",
        className,
      )}
    />
  );
  if (maxLength === undefined) return area;
  return (
    <div className="flex flex-col gap-1">
      {area}
      {showCount && (
        <span id={counterId} className={cn("tabular self-end text-meta", length >= maxLength ? "font-bold text-ink" : "text-gray")}>
          {length}/{maxLength}
          {length >= maxLength && <span className="sr-only"> karakter, sınıra ulaştın</span>}
        </span>
      )}
    </div>
  );
}

/** Tek satır metin girdisi. Telefonda yazı 16 px (yakınlaştırma olmasın). */
export function Input({ className, ...p }: ComponentProps<"input">) {
  return (
    <input
      {...p}
      className={cn(
        "h-12 w-full rounded-control border border-line-strong bg-paper px-3.5 text-body placeholder:text-gray focus:border-ink aria-invalid:border-ink",
        className,
      )}
    />
  );
}

export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn("h-11 w-full rounded-control border border-line-strong bg-paper px-3 text-body focus:border-ink", className)}
      {...p}
    >
      {children}
    </select>
  );
}

export function FieldLabel({ children, htmlFor, hint, className }: { children: ReactNode; htmlFor?: string; hint?: string; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("flex items-baseline justify-between gap-3 text-ui font-bold", className)}>
      {children}
      {hint && <span className="text-meta font-normal text-gray">{hint}</span>}
    </label>
  );
}

const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/** Telefonda alttan açılan panel. Açılınca odak içeri girer, Tab panelde döner, kapanınca odak geri döner. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  // onClose çoğu yerde satır içi veriliyor; efekt her render'da yeniden kurulup odağı çalmasın.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const items = () => [...(panel.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
    // Kapat düğmesi paneldeki ilk odaklanabilir öğe.
    items()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return closeRef.current();
      if (e.key !== "Tab") return;
      const list = items();
      if (list.length === 0) return;
      const first = list[0]!;
      const last = list[list.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center lg:justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Kapat" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <div ref={panel} className="relative max-h-[85vh] w-full overflow-y-auto rounded-t-sheet bg-paper px-4 pb-8 pt-3 shadow-pop lg:max-w-[560px] lg:rounded-sheet lg:px-6">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-line-strong lg:hidden" />
        <div className="flex justify-end">
          <button type="button" onClick={onClose} aria-label="Kapat" className="inline-flex h-11 w-11 items-center justify-center">
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Hata kutusu. Nar kırmızısı sadece aciliyet içindir (kural 9), hata için siyah kenarlık. */
export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  const msg = error instanceof Error && error.message ? error.message : "Bir şeyler ters gitti.";
  // Soru/profil yoksa ya da yetki yoksa tekrar denemek işe yaramaz.
  const retryable = !(isRepoError(error) && (error.code === "NOT_FOUND" || error.code === "FORBIDDEN"));
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-ink px-3 py-2.5 text-small">
      <span>{msg}</span>
      {onRetry && retryable && (
        <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center font-bold underline underline-offset-4">
          Tekrar dene
        </button>
      )}
    </div>
  );
}

/**
 * Ekran okuyucu duyurusu. Canlı bölge sayfada baştan durmalı; sonradan eklenen bölgeyi
 * okuyucuların çoğu duyurmaz. Aynı metin üst üste gelirse de okunsun diye sayaç tutulur.
 */
export function useAnnouncer() {
  const [msg, setMsg] = useState({ text: "", n: 0 });
  const announce = useCallback((text: string) => setMsg((m) => ({ text, n: m.n + 1 })), []);
  const node = (
    <p role="status" className="sr-only">
      {msg.text}
      {msg.n % 2 ? " " : ""}
    </p>
  );
  return [node, announce] as const;
}

export function Loading({ label = "Yükleniyor…" }: { label?: string }) {
  return (
    <p role="status" className="py-8 text-center text-small text-gray">
      {label}
    </p>
  );
}
