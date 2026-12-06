import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isHttpMode } from "@/data/source";
import { LoginPage } from "@/features/auth";
import { AccountForm, type AccountMode } from "@/features/session/account-form";
import { Logo } from "@/features/shell";

export const metadata: Metadata = { title: "Giriş" };

/** Giriş onaylı tasarımdaki formla; kayıttan sonraki e-posta adımları (doğrulama, şifre sıfırlama) `?islem=` ile. */
export default async function GirisPage({ searchParams }: { searchParams: Promise<{ islem?: string | string[] }> }) {
  const showDemo = !isHttpMode || (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEMO_AUTH !== "false");
  const { islem } = await searchParams;
  if (islem === "kayit") redirect("/kayit");
  if (islem === "demo" && showDemo) redirect("/demo");
  const modes: AccountMode[] = ["unuttum", "dogrula", "dogrulama-iste", "yeni-sifre"];
  const mode = isHttpMode ? modes.find((option) => option === islem) : undefined;
  if (!mode) return <LoginPage showDemo={showDemo} />;
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1248px] items-center justify-between px-4 py-3.5 lg:px-6">
          <Logo />
        </div>
      </header>
      <AccountForm key={mode} mode={mode} showDemo={showDemo} />
    </>
  );
}
