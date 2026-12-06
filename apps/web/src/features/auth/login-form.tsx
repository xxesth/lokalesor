"use client";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ErrorNote, FieldLabel, Input } from "@/components/ui/misc";
import { accountAuth } from "@/data";
import { isHttpMode } from "@/data/source";
import { useSession } from "@/features/session";
import { AuthShell, FieldError, NotConnectedNote, RevealButton } from "./auth-shell";
import { fieldErrors, loginInput, type LoginInput } from "./schema";

type Field = keyof LoginInput;

export function LoginPage({ showDemo = true }: { showDemo?: boolean }) {
  const [values, setValues] = useState<LoginInput>({ email: "", password: "" });
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { session, role, refresh } = useSession();
  const router = useRouter();
  const signIn = useMutation({
    gcTime: 0,
    async mutationFn(input: LoginInput) {
      await accountAuth.signIn({
        email: input.email.trim(),
        password: input.password,
      });
      await refresh();
    },
  });
  useEffect(() => {
    if (isHttpMode && session) router.replace(role === "local" ? "/lokal/gelen-kutusu" : "/ana-sayfa");
  }, [session, role, router]);
  const errors = submitted ? fieldErrors<Field>(loginInput.safeParse(values)) : {};
  const set = (k: Field, v: string) => {
    setValues({ ...values, [k]: v });
    setDone(false);
    signIn.reset();
  };

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitted(true);
    const result = loginInput.safeParse(values);
    if (!result.success) {
      const first = result.error.issues[0]?.path[0];
      document.getElementById(`login-${String(first)}`)?.focus();
      return;
    }
    // Mock modunda arka uç yok: form doğrulanır, demoya yönlendirilir.
    if (isHttpMode) signIn.mutate(result.data);
    else setDone(true);
  }

  const invalid = (k: Field) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `login-${k}-error` } : {});

  return (
    <AuthShell
      title="Tekrar hoş geldin"
      intro={<p>Gittiğin şehrin yerlisine sor ya da kendi şehrinde soruları cevapla.</p>}
      aside={{ text: "Hesabın yok mu?", href: "/kayit", label: "Kayıt ol" }}
    >
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="login-email">E-posta</FieldLabel>
          <Input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            value={values.email}
            onChange={(e) => set("email", e.target.value)}
            {...invalid("email")}
          />
          <FieldError id="login-email-error" message={errors.email} />
        </div>
        <div className="flex flex-col gap-2">
          <FieldLabel htmlFor="login-password">Şifre</FieldLabel>
          <div className="relative">
            <Input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={values.password}
              onChange={(e) => set("password", e.target.value)}
              className="pr-20"
              {...invalid("password")}
            />
            <RevealButton shown={showPassword} onToggle={() => setShowPassword(!showPassword)} />
          </div>
          <FieldError id="login-password-error" message={errors.password} />
        </div>
        <ErrorNote error={signIn.error} />
        <Button type="submit" className="w-full" disabled={signIn.isPending}>
          {signIn.isPending ? "Giriş yapılıyor…" : "Giriş yap"}
        </Button>
        {done && <NotConnectedNote action="Giriş" />}
        {isHttpMode && (
          <nav aria-label="Hesap işlemleri" className="flex flex-wrap gap-x-4">
            <Link href="/giris?islem=unuttum" className="inline-flex min-h-11 items-center text-ui font-semibold underline underline-offset-4">
              Şifremi unuttum
            </Link>
            <Link href="/giris?islem=dogrulama-iste" className="inline-flex min-h-11 items-center text-ui font-semibold underline underline-offset-4">
              Doğrulama e-postası iste
            </Link>
          </nav>
        )}
      </form>
      <p className="text-ui text-ink-2">
        Hesabın yok mu?{" "}
        <Link href="/kayit" className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">
          Kayıt ol
        </Link>
      </p>
      {showDemo && (
        <div className="flex flex-col gap-1 border-t border-line pt-5">
          <p className="text-meta text-gray">Sunum ve deneme için</p>
          <Link href="/demo" className="inline-flex min-h-11 items-center self-start text-ui font-bold underline underline-offset-4">
            Demo hesabıyla dene
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
