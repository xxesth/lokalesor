import { cn } from "@/lib/cn";
import { SealIcon } from "./icons";

export function VerifiedSeal({ size = 15 }: { size?: number }) {
  return <SealIcon size={size} title="Doğrulanmış" />;
}

/** `className` verilirse varsayılan yazı stilinin yerine geçer (cn sınıfları birleştirmez); profilde 13/14 px kalın. */
export function VerifiedBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className ?? "text-caption font-semibold text-ink-2")}>
      <SealIcon size={15} />
      Doğrulanmış
    </span>
  );
}
