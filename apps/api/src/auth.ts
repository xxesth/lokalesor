import { DEMO_START_CITY, findDemoUser } from "@lokale/core";
import { accounts, sessions, users, verifications, type Db } from "@lokale/db";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";

export interface AuthOptions {
  db: Db;
  baseURL: string;
  secret: string;
  demo: boolean;
  production: boolean;
}

export const demoSignInBody = z.object({ userId: z.string().min(1) });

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

export function createAuth(options: AuthOptions) {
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
    database: drizzleAdapter(options.db, { provider: "pg", schema: { accounts, sessions, users, verifications } }),
    user: {
      modelName: "users",
      additionalFields: {
        color: { type: "string", input: false, returned: false },
        homeCity: { type: "string", input: false, returned: false },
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
    advanced: { useSecureCookies: options.production, ipAddress: { disableIpTracking: true } },
    plugins: options.demo && !options.production ? [{ id: "demo-sign-in", endpoints: { demoSignIn } }] : [],
  });
}

export type Auth = ReturnType<typeof createAuth>;
