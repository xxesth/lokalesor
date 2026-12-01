import { cn } from "@/lib/cn";

/** Günlük soru limiti seçici (1-5). Ayarlar ve kayıt ekranı ortak kullanır. */
export function LimitSegment({ value, onChange, label = "Günlük soru limiti" }: { value: number; onChange: (n: number) => void; label?: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex self-start overflow-hidden rounded-control border border-ink">
      {[1, 2, 3, 4, 5].map((n, i) => (
        <button
          key={n}
          type="button"
          aria-pressed={value === n}
          onClick={() => onChange(n)}
          className={cn("h-11 w-12 text-small font-bold", i > 0 && "border-l border-ink", value === n ? "bg-ink text-paper" : "bg-paper")}
        >
          {n}
        </button>
      ))}
    </div>
  );
}
