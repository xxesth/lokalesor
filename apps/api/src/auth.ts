import { DEMO_START_CITY, findDemoUser } from "@lokale/core";
import { accounts, sessions, users, verifications, type Db } from "@lokale/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import type { SendAccountEmail } from "@/account-mail";

export interface AuthOptions {
  db: Db;
  baseURL: string;
  secret: string;
  demo: boolean;
  production: boolean;
  sendAccountEmail?: SendAccountEmail;
}

export const demoSignInBody = z.object({ userId: z.string().min(1) });
export const accountPasswordLimits = { min: 8, max: 128 } as const;

export function getTrustedOrigins(options: AuthOptions): string[] {
  const { origin, hostname, port, protocol } = new URL(options.baseURL);
  if (options.production) return [origin];
  const origins = [origin, "http://localhost:3000", "http://127.0.0.1:3000"];
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    const otherHost = hostname === "localhost" ? "127.0.0.1" : "localhost";
    origins.push(`${protocol}//${otherHost}${port ? `:${port}` : ""}`);
  }
  return origins;
}

export function createAuth(options: AuthOptions, onEmailError?: () => void) {
  const send = options.sendAccountEmail;
  const sendLink = (to: string, mode: "dogrula" | "yeni-sifre", token: string) => {
    const url = new URL("/giris", options.baseURL);
    url.searchParams.set("islem", mode);
    url.hash = new URLSearchParams({ token }).toString();
    const subject = mode === "dogrula" ? "Lokale Sor e-posta doğrulaması" : "Lokale Sor şifre sıfırlama";
    void send?.({ to, subject, text: `${subject} için bu bağlantıyı aç:\n${url.href}\n\nBu isteği sen yapmadıysan e-postayı yok sayabilirsin.` })
      .catch(() => onEmailError?.());
  };
  const demoSignIn = createAuthEndpoint("/demo/sign-in", {
    method: "POST",
    body: demoSignInBody,
  }, async (ctx) => {
    const user = await findDemoUser(options.db, ctx.body.userId);
    const authUser = user && await ctx.context.internalAdapter.findUserById(user.id);
    if (!user || !authUser) throw new APIError("NOT_FOUND", { code: "NOT_FOUND", message: "Kullanıcı bulunamadı." });

    const session = await ctx.context.internalAdapter.createSession(user.id);
    await setSessionCookie(ctx, { session, user: authUser });
    return ctx.json({ user, currentCity: DEMO_START_CITY, roleOverride: null });
  });

  return betterAuth({
    appName: "Lokale Sor",
    baseURL: options.baseURL,
    basePath: "/api/auth",
    secret: options.secret,
    trustedOrigins: getTrustedOrigins(options),
    emailAndPassword: {
      enabled: !!send, requireEmailVerification: true, autoSignIn: false,
      minPasswordLength: accountPasswordLimits.min, maxPasswordLength: accountPasswordLimits.max,
      resetPasswordTokenExpiresIn: 30 * 60, revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => sendLink(user.email, "yeni-sifre", token),
    },
    emailVerification: {
      sendOnSignUp: true, sendOnSignIn: true, autoSignInAfterVerification: false, expiresIn: 60 * 60,
      sendVerificationEmail: async ({ user, token }) => sendLink(user.email, "dogrula", token),
    },
    database: drizzleAdapter(options.db, { provider: "pg", schema: { accounts, sessions, users, verifications } }),
    user: {
      modelName: "users",
      additionalFields: {
        color: { type: "string", returned: false },
        homeCity: { type: "string", returned: false },
        homeDistrict: { type: "string", required: false, returned: false },
        interests: { type: "string[]", required: false, returned: false },
        dailyLimit: { type: "number", required: false, returned: false },
      },
    },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },
    session: {
      modelName: "sessions",
      additionalFields: {
        currentCity: { type: "string", required: false, input: false, defaultValue: DEMO_START_CITY },
        roleOverride: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: { session: { create: { before: async (session) => ({ data: { ...session, ipAddress: "" } }) } } },
    rateLimit: { enabled: options.production, customRules: { "/sign-up/email": { window: 60, max: 5 },
      "/sign-in/email": { window: 60, max: 10 }, "/request-password-reset": { window: 60, max: 5 },
    } },
    advanced: {
      useSecureCookies: options.production,
      ipAddress: { ipAddressHeaders: ["x-lokale-client-ip"] },
    },
    plugins: options.demo && !options.production ? [{ id: "demo-sign-in", endpoints: { demoSignIn } }] : [],
  });
}

export type Auth = ReturnType<typeof createAuth>;
