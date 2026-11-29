import type { Metadata } from "next";
import { MyArchivePage } from "@/features/archive";
import { RoleGate } from "@/features/shell";

export const metadata: Metadata = { title: "Soru arşivim" };

export default function Page() {
  return (
    <RoleGate role="local" body="Cevaplarını ve arşivini görmek için Lokal moduna geçmen gerekiyor.">
      <MyArchivePage />
    </RoleGate>
  );
}
