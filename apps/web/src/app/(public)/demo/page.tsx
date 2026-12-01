import type { Metadata } from "next";
import Link from "next/link";
import { DemoUserPicker } from "@/features/session";
import { Logo } from "@/features/shell";

export const metadata: Metadata = { title: "Demo girişi" };

/** Hazır kullanıcı seçimi. Gerçek giriş bağlanınca kaldırılacak (giriş ekranındaki bağlantıyla birlikte). */
export default function DemoPage() {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-3.5 lg:px-6">
          <Logo />
          <Link href="/giris" className="inline-flex min-h-11 items-center text-small font-bold underline underline-offset-4">
            Hesabınla giriş yap
          </Link>
        </div>
      </header>
      <DemoUserPicker />
    </>
  );
}
