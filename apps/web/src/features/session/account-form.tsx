"use client";

import { TOPICS, type Topic } from "@lokale/contracts";
import { CITIES, TOPIC_LABELS } from "@lokale/domain";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type ComponentProps, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ErrorNote, FieldLabel, Select } from "@/components/ui/misc";
import { accountAuth } from "@/data";
import { useSession } from "./session-provider";

const titles = {
  giris: "Giriş yap",
  kayit: "Hesap oluştur",
  unuttum: "Şifremi unuttum",
  dogrula: "E-posta adresini doğrula",
  "dogrulama-iste": "Doğrulama e-postası iste",
  "yeni-sifre": "Yeni şifre belirle",
};

export type AccountMode = keyof typeof titles;

function Input(props: ComponentProps<"input">) {
  return <input className="h-11 w-full rounded-control border border-line-strong bg-paper px-3 text-body focus:border-ink" {...props} />;
}

const feedback: Partial<Record<AccountMode, string>> = {
  kayit: "Doğrulama bağlantısı için e-posta kutunu kontrol et. Hesabın zaten varsa giriş yapabilir veya yeni bir bağlantı isteyebilirsin.",
  unuttum: "Bu adresle bir hesap varsa şifre sıfırlama bağlantısı e-posta kutuna gelecek.",
  dogrula: "E-posta adresin doğrulandı. Şimdi giriş yapabilirsin.",
  "dogrulama-iste": "Bu adreste doğrulanmamış bir hesap varsa e-posta kutuna yeni bir bağlantı gelecek.",
  "yeni-sifre": "Şifren güncellendi. Yeni şifrenle giriş yapabilirsin.",
};

const authHref = (mode: AccountMode) => (mode === "giris" ? "/giris" : mode === "kayit" ? "/kayit" : `/giris?islem=${mode}`);
const linkClass = "inline-flex min-h-11 items-center text-ui font-semibold underline underline-offset-4";
const minPasswordLength = 8;

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

function readToken() {
  return new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
}

export function AccountForm({ mode, showDemo }: { mode: AccountMode; showDemo: boolean }) {
  const { session, role, refresh } = useSession();
  const router = useRouter();
  const [city, setCity] = useState("");
  const [interests, setInterests] = useState<Topic[]>([]);
  const token = useSyncExternalStore(subscribeToHash, readToken, () => "");
  const needsToken = mode === "dogrula" || mode === "yeni-sifre";
  const registration = mode === "kayit";
  const emailField = !needsToken;
  const passwordField = mode === "giris" || registration || mode === "yeni-sifre";
  const mutation = useMutation({
    gcTime: 0,
    async mutationFn(data: FormData) {
      const field = (name: string) => String(data.get(name) ?? "");
      const email = field("email").trim();
      const password = field("password");
      switch (mode) {
        case "giris":
          await accountAuth.signIn({ email, password });
          await refresh();
          return;
        case "kayit":
          if (password !== field("confirmation")) throw new Error("Şifreler eşleşmiyor.");
          return accountAuth.signUp({ email, password, name: field("name"), homeCity: city,
            homeDistrict: field("district") || undefined, interests, dailyLimit: Number(field("limit")) });
        case "dogrula":
          return accountAuth.verifyEmail(token);
        case "unuttum":
          return accountAuth.requestPasswordReset(email);
        case "dogrulama-iste":
          return accountAuth.resendVerification(email);
        case "yeni-sifre":
          if (password !== field("confirmation")) throw new Error("Şifreler eşleşmiyor.");
          return accountAuth.resetPassword(token, password);
      }
    },
  });
  useEffect(() => {
    if (mode === "giris" && session) router.replace(role === "local" ? "/lokal/gelen-kutusu" : "/ana-sayfa");
  }, [mode, session, role, router]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate(new FormData(event.currentTarget));
  }

  const districts = CITIES.find(({ id }) => id === city)?.districts ?? [];
  return (
    <main id="icerik" className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-10 lg:py-16">
      <h1 className="text-h1-m font-extrabold tracking-heading lg:text-h1-d">{titles[mode]}</h1>
      {mutation.isSuccess && feedback[mode] ? (
        <p role="status" className="rounded-control bg-mist p-4 text-ui">{feedback[mode]}</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          {registration && (
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="account-name">Adın</FieldLabel>
              <Input id="account-name" name="name" autoComplete="name" required minLength={2} maxLength={60} />
            </div>
          )}
          {emailField && (
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="account-email">E-posta adresin</FieldLabel>
              <Input id="account-email" name="email" type="email" autoComplete="email" required maxLength={254} />
            </div>
          )}
          {passwordField && (
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="account-password" hint={mode !== "giris" ? `En az ${minPasswordLength} karakter kullan.` : undefined}>
                {mode === "yeni-sifre" ? "Yeni şifre" : "Şifre"}
              </FieldLabel>
              <Input id="account-password" name="password" type="password" required maxLength={128}
                minLength={mode === "giris" ? undefined : minPasswordLength} autoComplete={mode === "giris" ? "current-password" : "new-password"} />
            </div>
          )}
          {(registration || mode === "yeni-sifre") && (
            <div className="flex flex-col gap-2">
              <FieldLabel htmlFor="account-confirmation">Şifreyi tekrar yaz</FieldLabel>
              <Input id="account-confirmation" name="confirmation" type="password" autoComplete="new-password" required maxLength={128} />
            </div>
          )}
          {registration && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <FieldLabel htmlFor="account-city">Yaşadığın şehir</FieldLabel>
                  <Select id="account-city" value={city} onChange={(event) => setCity(event.target.value)} required>
                    <option value="">Şehir seç</option>
                    {CITIES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <FieldLabel htmlFor="account-district">Semt (isteğe bağlı)</FieldLabel>
                  <Select key={city} id="account-district" name="district" disabled={districts.length === 0}>
                    <option value="">Semt seç</option>
                    {districts.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </Select>
                </div>
              </div>
              <fieldset className="flex flex-wrap gap-2">
                <legend className="mb-2 text-ui font-semibold">İlgi alanların</legend>
                {TOPICS.map((topic) => (
                  <Chip key={topic} pressed={interests.includes(topic)} onClick={() =>
                    setInterests((chosen) => chosen.includes(topic) ? chosen.filter((item) => item !== topic) : [...chosen, topic])}>
                    {TOPIC_LABELS[topic]}
                  </Chip>
                ))}
              </fieldset>
              <div className="flex flex-col gap-2">
                <FieldLabel htmlFor="account-limit" hint="Lokal modunda bir günde alabileceğin soru sayısı.">Günlük soru limiti</FieldLabel>
                <Select id="account-limit" name="limit" defaultValue="2">
                  {[1, 2, 3, 4, 5].map((limit) => <option key={limit} value={limit}>{limit}</option>)}
                </Select>
              </div>
            </>
          )}
          {needsToken && !token && <p className="text-ui">E-postandaki bağlantıyı açarak devam et.</p>}
          <ErrorNote error={mutation.error} />
          <Button type="submit" disabled={mutation.isPending || (needsToken && !token)}>
            {mutation.isPending ? "İşleniyor…" : titles[mode]}
          </Button>
        </form>
      )}
      <nav aria-label="Hesap işlemleri" className="flex flex-wrap gap-x-4 gap-y-1">
        {mode !== "giris" && <Link className={linkClass} href={authHref("giris")}>Girişe dön</Link>}
        {mode === "giris" && <Link className={linkClass} href={authHref("kayit")}>Hesap oluştur</Link>}
        {(mode === "giris" || mode === "yeni-sifre") && <Link className={linkClass} href={authHref("unuttum")}>Şifremi unuttum</Link>}
        {(["giris", "kayit", "dogrula"] as AccountMode[]).includes(mode) &&
          <Link className={linkClass} href={authHref("dogrulama-iste")}>Doğrulama e-postası iste</Link>}
        {showDemo && <Link className={linkClass} href="/demo">Demo hesapları</Link>}
      </nav>
    </main>
  );
}
