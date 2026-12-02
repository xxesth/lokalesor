import type { Metadata } from "next";
import Link from "next/link";
import { isHttpMode } from "@/data/source";
import { LoginPage } from "@/features/auth";
import { DemoUserPicker } from "@/features/session";
import { AccountForm, type AccountMode } from "@/features/session/account-form";
import { Logo } from "@/features/shell";

export const metadata: Metadata = { title: "Giriş" };

export default async function GirisPage({ searchParams }: { searchParams: Promise<{ islem?: string | string[] }> }) {
  // Mock modunda arka uç yok: onaylı tasarımdaki form gösterilir, geçerli gönderim demoya yönlendirir.
  if (!isHttpMode) return <LoginPage />;
  const { islem } = await searchParams;
  const showDemo = isHttpMode && process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEMO_AUTH !== "false";
  const demo = showDemo && (!islem || islem === "demo");
  const modes: AccountMode[] = ["giris", "kayit", "unuttum", "dogrula", "dogrulama-iste", "yeni-sifre"];
  const mode = modes.find((option) => option === islem) ?? "giris";
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-3.5 lg:px-6">
          <Logo />
          {demo && <Link href="/giris?islem=giris" className="inline-flex min-h-11 items-center text-ui font-semibold underline underline-offset-4">Hesapla giriş yap</Link>}
        </div>
      </header>
      {demo ? <DemoUserPicker /> : <AccountForm key={mode} mode={mode} showDemo={showDemo} />}
    </>
  );
}
