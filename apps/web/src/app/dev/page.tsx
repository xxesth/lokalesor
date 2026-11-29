import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isHttpMode } from "@/data/source";
import { DevPanel } from "@/features/dev-panel";

export const metadata: Metadata = { title: "Geliştirici paneli" };

export default function Page() {
  if (isHttpMode) redirect("/giris");
  return <DevPanel />;
}
