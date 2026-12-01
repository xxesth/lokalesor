"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldLabel, Input } from "@/components/ui/misc";
import { AuthShell, FieldError, NotConnectedNote, RevealButton } from "./auth-shell";
import { fieldErrors, loginInput, type LoginInput } from "./schema";

type Field = keyof LoginInput;

export function LoginPage() {
  const [values, setValues] = useState<LoginInput>({ email: "", password: "" });
  const [submitted, setSubmitted] = useState(false);
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const errors = submitted ? fieldErrors<Field>(loginInput.safeParse(values)) : {};
  const set = (k: Field, v: string) => {
    setValues({ ...values, [k]: v });
    setDone(false);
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
    // Sözleşmede signIn yok: şimdilik bağlı değil.
    setDone(true);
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
          <Input id="login-email" type="email" inputMode="email" autoComplete="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...invalid("email")} />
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
        <Button type="submit" className="w-full">
          Giriş yap
        </Button>
        {done && <NotConnectedNote action="Giriş" />}
      </form>
      <p className="text-ui text-ink-2">
        Hesabın yok mu?{" "}
        <Link href="/kayit" className="inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">
          Kayıt ol
        </Link>
      </p>
      <div className="flex flex-col gap-1 border-t border-line pt-5">
        <p className="text-meta text-gray">Sunum ve deneme için</p>
        <Link href="/demo" className="inline-flex min-h-11 items-center self-start text-ui font-bold underline underline-offset-4">
          Demo hesabıyla dene
        </Link>
      </div>
    </AuthShell>
  );
}
