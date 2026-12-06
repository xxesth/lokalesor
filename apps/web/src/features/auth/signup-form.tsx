"use client";
import { TOPICS } from "@lokale/contracts";
import { CITIES, TOPIC_LABELS } from "@lokale/domain";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { LimitSegment } from "@/components/ui/limit-segment";
import { ErrorNote, FieldLabel, Input, Select } from "@/components/ui/misc";
import { accountAuth } from "@/data";
import { isHttpMode } from "@/data/source";
import { AuthShell, FieldError, NotConnectedNote, RevealButton } from "./auth-shell";
import { fieldErrors, signupInput, type SignupInput } from "./schema";

type Field = keyof SignupInput;

const EMPTY: SignupInput = {
  name: "",
  email: "",
  password: "",
  homeCity: "",
  homeDistrict: null,
  interests: [],
  dailyLimit: 2,
};

/** Kayıt (brief #1): ad, yaşadığı şehir, semt, ilgi alanları, günlük soru limiti. Kişi rengi sistemce atanır (seçimi Faz 3). */
export function SignupPage() {
  const [values, setValues] = useState<SignupInput>(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const signUp = useMutation({
    gcTime: 0,
    mutationFn: ({ homeDistrict, email, ...rest }: SignupInput) =>
      accountAuth.signUp({
        ...rest,
        email: email.trim(),
        homeDistrict: homeDistrict ?? undefined,
      }),
  });
  const errors = submitted ? fieldErrors<Field>(signupInput.safeParse(values)) : {};
  const update = (patch: Partial<SignupInput>) => {
    setValues({ ...values, ...patch });
    setDone(false);
    signUp.reset();
  };
  const districts = CITIES.find((c) => c.id === values.homeCity)?.districts ?? [];

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitted(true);
    const result = signupInput.safeParse(values);
    if (!result.success) {
      const first = result.error.issues[0]?.path[0];
      document.getElementById(`signup-${String(first)}`)?.focus();
      return;
    }
    // Mock modunda arka uç yok: form doğrulanır, demoya yönlendirilir.
    if (isHttpMode) signUp.mutate(result.data);
    else setDone(true);
  }

  const invalid = (k: Field) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `signup-${k}-error` } : {});
  const toggleTopic = (t: (typeof TOPICS)[number]) =>
    update({
      interests: values.interests.includes(t) ? values.interests.filter((x) => x !== t) : [...values.interests, t],
    });

  return (
    <AuthShell
      title="Hesap oluştur"
      intro={
        <div className="flex flex-col gap-4">
          <p>Yaşadığın şehirde lokalsin: oraya gelenlerin sorularını cevaplarsın. Başka bir şehre gidince turistsin: oranın yerlisine sorarsın.</p>
          <p className="rounded-panel bg-mist p-4 text-meta leading-4.75 lg:text-small lg:leading-5.25">
            E-posta adresin hiçbir ekranda gösterilmez. Konum olarak sadece şehir ve semt tutarız.
          </p>
        </div>
      }
      aside={{ text: "Hesabın var mı?", href: "/giris", label: "Giriş yap" }}
    >
      {signUp.isSuccess ? (
        <div role="status" className="flex flex-col gap-2 rounded-panel bg-mist p-4 text-small text-ink-2">
          <p>
            <b className="text-ink">Neredeyse bitti.</b> Doğrulama bağlantısı için e-posta kutunu kontrol et. Hesabın zaten varsa giriş yapabilir ya da yeni bir
            bağlantı isteyebilirsin.
          </p>
          <Link href="/giris?islem=dogrulama-iste" className="inline-flex min-h-11 items-center self-start font-bold text-ink underline underline-offset-4">
            Doğrulama e-postası iste
          </Link>
        </div>
      ) : (
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="signup-name" hint="Profilinde ve cevaplarında görünür">
              Adın
            </FieldLabel>
            <Input id="signup-name" autoComplete="name" value={values.name} onChange={(e) => update({ name: e.target.value })} {...invalid("name")} />
            <FieldError id="signup-name-error" message={errors.name} />
          </div>
          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="signup-email" hint="Kimseye gösterilmez">
              E-posta
            </FieldLabel>
            <Input
              id="signup-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={values.email}
              onChange={(e) => update({ email: e.target.value })}
              {...invalid("email")}
            />
            <FieldError id="signup-email-error" message={errors.email} />
          </div>
          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="signup-password" hint="En az 8 karakter">
              Şifre
            </FieldLabel>
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={values.password}
                onChange={(e) => update({ password: e.target.value })}
                className="pr-20"
                {...invalid("password")}
              />
              <RevealButton shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
            </div>
            <FieldError id="signup-password-error" message={errors.password} />
          </div>

          <div className="flex flex-col gap-3 border-t border-line pt-6">
            <FieldLabel htmlFor="signup-homeCity" hint="Burada lokal olursun">
              Yaşadığın şehir
            </FieldLabel>
            <Select
              id="signup-homeCity"
              className="h-12"
              value={values.homeCity}
              onChange={(e) => update({ homeCity: e.target.value, homeDistrict: null })}
              {...invalid("homeCity")}
            >
              <option value="">Şehir seç</option>
              {CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <FieldError id="signup-homeCity-error" message={errors.homeCity} />
          </div>
          <div className="flex flex-col gap-3">
            <FieldLabel htmlFor="signup-homeDistrict" hint="İsteğe bağlı">
              Semtin
            </FieldLabel>
            <Select
              id="signup-homeDistrict"
              className="h-12"
              value={values.homeDistrict ?? ""}
              disabled={districts.length === 0}
              onChange={(e) => update({ homeDistrict: e.target.value || null })}
            >
              <option value="">{values.homeCity ? "Semt seçme" : "Önce şehri seç"}</option>
              {districts.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <fieldset className="flex flex-col gap-3" aria-describedby={errors.interests ? "signup-interests-error" : undefined}>
            <legend className="mb-3 flex w-full items-baseline justify-between gap-3 text-ui font-bold">
              Cevaplamak istediğin konular <span className="text-meta font-normal text-gray">Bu konulardaki sorular sana gelir</span>
            </legend>
            <div id="signup-interests" tabIndex={-1} className="flex flex-wrap gap-1.5 focus:outline-none">
              {TOPICS.map((t) => (
                <Chip key={t} pressed={values.interests.includes(t)} onClick={() => toggleTopic(t)}>
                  {TOPIC_LABELS[t]}
                </Chip>
              ))}
            </div>
            <FieldError id="signup-interests-error" message={errors.interests} />
          </fieldset>
          <div className="flex flex-col gap-3">
            <FieldLabel hint="Sonra Ayarlar'dan değiştirebilirsin">Günde en fazla kaç soru cevaplarsın?</FieldLabel>
            <LimitSegment value={values.dailyLimit} onChange={(n) => update({ dailyLimit: n })} />
          </div>

          <ErrorNote error={signUp.error} />
          <Button type="submit" className="w-full" disabled={signUp.isPending}>
            {signUp.isPending ? "Kaydediliyor…" : "Kayıt ol"}
          </Button>
          {done && <NotConnectedNote action="Kayıt" />}
        </form>
      )}
      <p className="text-ui text-ink-2">
        Hesabın var mı?{" "}
        <Link href="/giris" className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">
          Giriş yap
        </Link>
      </p>
    </AuthShell>
  );
}
