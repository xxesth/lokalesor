// Giriş ve kayıt formlarının doğrulaması.
// Geçici: AuthPort'ta henüz signIn/signUp yok (progress.md → Sözleşme talepleri).
// Talep onaylanınca bu şemalar `@lokale/contracts`'a taşınır, sınırlar sunucuyla aynı kalır.
import { TOPICS } from "@lokale/contracts";
import { z } from "zod";

export const loginInput = z.object({
  email: z.email("Geçerli bir e-posta adresi yaz."),
  password: z.string().min(1, "Şifreni yaz."),
});
export type LoginInput = z.infer<typeof loginInput>;

/** Ad sınırları `settingsPatch.name` ile aynı (2-60). */
export const signupInput = z.object({
  name: z.string().trim().min(2, "Adın en az 2 harf olmalı.").max(60, "Adın en fazla 60 karakter olabilir."),
  email: z.email("Geçerli bir e-posta adresi yaz."),
  password: z.string().min(8, "Şifren en az 8 karakter olmalı.").max(128, "Şifren en fazla 128 karakter olabilir."),
  homeCity: z.string().min(1, "Yaşadığın şehri seç."),
  homeDistrict: z.string().nullable(),
  interests: z.array(z.enum(TOPICS)).min(1, "En az bir konu seç."),
  dailyLimit: z.number().int().min(1).max(5),
});
export type SignupInput = z.infer<typeof signupInput>;

/** Alan adı → ilk hata mesajı. */
export function fieldErrors<T extends string>(result: z.ZodSafeParseResult<unknown>): Partial<Record<T, string>> {
  if (result.success) return {};
  const out: Partial<Record<T, string>> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0]) as T;
    out[key] ??= issue.message;
  }
  return out;
}
