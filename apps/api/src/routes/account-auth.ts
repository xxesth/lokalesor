import { randomInt } from "node:crypto";
import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { PERSON_COLORS, RepoError, TOPICS, settingsPatch } from "@lokale/contracts";
import { validateAccountLocation } from "@lokale/core";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { accountPasswordLimits } from "@/auth";

const email = z.email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(accountPasswordLimits.min).max(accountPasswordLimits.max);
const token = z.string().min(1).max(4096);
const credentials = z.object({ email, password: z.string().min(1).max(accountPasswordLimits.max) });
const registration = credentials.extend({
  name: settingsPatch.shape.name.unwrap(),
  password,
  homeCity: z.string().min(1).max(64),
  homeDistrict: z.string().min(1).max(64).optional(),
  interests: z.array(z.enum(TOPICS)).max(TOPICS.length).default([]),
  dailyLimit: settingsPatch.shape.dailyLimit.unwrap().default(2),
});

type AuthRequest = (
  request: FastifyRequest, pathname: string, options?: { body?: object; query?: URLSearchParams },
) => Promise<Response>;

export function registerAccountAuthRoutes(instance: FastifyInstance, authenticate: AuthRequest): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const response = { 204: z.null() };

  async function finish(reply: FastifyReply, result: Response, message: string) {
    if (!result.ok) {
      const body = await result.json().catch(() => null) as { code?: string } | null;
      if (result.status === 429) {
        const retryAfter = result.headers.get("retry-after");
        if (retryAfter) reply.header("retry-after", retryAfter);
        return reply.code(429).send({ code: "TOO_MANY_REQUESTS", message: "Çok fazla deneme yaptın. Biraz bekleyip tekrar dene." });
      }
      if (result.status >= 500) {
        return reply.code(503).send({ code: "AUTH_UNAVAILABLE", message: "Hesap işlemi şu anda tamamlanamadı. Tekrar dene." });
      }
      if (body?.code === "EMAIL_NOT_VERIFIED") {
        throw new RepoError("FORBIDDEN", "Giriş yapmak için e-posta adresini doğrula.");
      }
      if (result.status === 401) throw new RepoError("UNAUTHENTICATED", message);
      throw new RepoError("VALIDATION", message);
    }
    const cookies = result.headers.getSetCookie();
    if (cookies.length) reply.header("set-cookie", cookies);
    await result.body?.cancel();
    return reply.code(204).send(null);
  }

  app.post("/api/auth/sign-up/email", { schema: { body: registration, response } }, async (request, reply) => {
    if (request.body.email.endsWith("@demo.local")) throw new RepoError("VALIDATION", "Kendi e-posta adresini kullan.");
    validateAccountLocation(request.body.homeCity, request.body.homeDistrict);
    const color = PERSON_COLORS[randomInt(PERSON_COLORS.length)];
    const body = { ...request.body, interests: [...new Set(request.body.interests)], color };
    return finish(reply, await authenticate(request, "/api/auth/sign-up/email", { body }), "Kayıt bilgilerini kontrol et.");
  });

  app.post("/api/auth/sign-in/email", { schema: { body: credentials, response } }, async (request, reply) =>
    finish(reply, await authenticate(request, "/api/auth/sign-in/email", { body: request.body }), "E-posta adresin veya şifren yanlış."));

  app.post("/api/auth/verify-email", { schema: { body: z.object({ token }), response } }, async (request, reply) =>
    finish(reply, await authenticate(request, "/api/auth/verify-email", { query: new URLSearchParams(request.body) }),
      "Doğrulama bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı iste."));

  app.post("/api/auth/send-verification-email", { schema: { body: z.object({ email }), response } }, async (request, reply) =>
    finish(reply, await authenticate(request, "/api/auth/send-verification-email", { body: request.body }),
      "Doğrulama isteği gönderilemedi."));

  app.post("/api/auth/request-password-reset", { schema: { body: z.object({ email }), response } }, async (request, reply) =>
    finish(reply, await authenticate(request, "/api/auth/request-password-reset", { body: request.body }),
      "Şifre sıfırlama isteği gönderilemedi."));

  app.post("/api/auth/reset-password", { schema: { body: z.object({ token, newPassword: password }), response } }, async (request, reply) =>
    finish(reply, await authenticate(request, "/api/auth/reset-password", { body: request.body }),
      "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş. Yeni bir bağlantı iste."));
}
