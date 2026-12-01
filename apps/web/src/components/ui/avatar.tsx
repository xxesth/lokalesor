import type { PersonColor } from "@lokale/contracts";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import { personStyle } from "@/lib/person-color";

/**
 * Kişi rengi dolgu + baş harf; `src` varsa fotoğraf (ADR-034). Renk tek başına bilgi taşımaz: yanında hep isim olur.
 * Süs olarak işaretli (aria-hidden): adı her zaman yanındaki metin söyler.
 */
export function Avatar({
  name,
  color,
  src,
  size = 36,
  className,
  ring,
}: {
  name: string;
  color: PersonColor;
  src?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const box = cn("inline-flex shrink-0 items-center justify-center rounded-full", ring && "ring-2 ring-paper", className);
  if (src) {
    // Harici depo (S3) ya da data URL: next/image ile optimize edilmez.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" aria-hidden width={size} height={size} style={{ width: size, height: size }} className={cn(box, "object-cover")} />;
  }
  return (
    <span
      aria-hidden
      style={{ ...personStyle(color), width: size, height: size, fontSize: Math.round(size * 0.42) }}
      className={cn(box, "bg-person font-bold text-person-on")}
    >
      {initials(name)}
    </span>
  );
}
