import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { RepoError, sessionPatch } from "@lokale/contracts";
import { listDemoUsers, updateSessionPreferences } from "@lokale/core";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { createAuth, demoSignInBody, getTrustedOrigins, type AuthOptions } from "@/auth";
import { createSessionReader } from "@/plugins/session";

export function registerSessionRoutes(instance: FastifyInstance, options: AuthOptions) {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  const auth = createAuth(options);
  const sessionReader = createSessionReader(auth, options.db);
  const trustedOrigins = getTrustedOrigins(options);

  app.addHook("onRequest", async (request, reply) => {
    reply.header("cache-control", "no-store");
    const origin = request.headers.origin;
    if (request.method !== "GET" && request.method !== "HEAD" && origin !== undefined && !trustedOrigins.includes(origin)) {
      throw new RepoError("FORBIDDEN", "This request origin is not allowed.");
    }
  });

  async function forwardAuthRequest(request: FastifyRequest, reply: FastifyReply) {
    const headers = fromNodeHeaders(request.headers);
    headers.delete("content-length");
    const response = await auth.handler(new Request(new URL(request.url, options.baseURL), {
      method: request.method,
      headers,
      body: request.body === undefined ? undefined : JSON.stringify(request.body),
    }));
    const cookies = response.headers.getSetCookie();
    if (cookies.length) reply.header("set-cookie", cookies);
    const contentType = response.headers.get("content-type");
    if (contentType) reply.type(contentType);
    const retryAfter = response.headers.get("retry-after");
    if (retryAfter) reply.header("retry-after", retryAfter);
    return reply.code(response.status).send(await response.text());
  }

  app.get("/api/me/session", { schema: { description: "Gets the current session, if signed in." } },
    async (request) => (await sessionReader.read(request))?.session ?? null);
  app.patch("/api/me/session", {
    schema: { description: "Updates the current session's city or role.", body: sessionPatch },
  }, async (request) => {
    const { id, session } = await sessionReader.require(request);
    const preferences = await updateSessionPreferences(options.db, id, request.body);
    return { ...session, ...preferences };
  });
  app.post("/api/auth/sign-out", { schema: { description: "Revokes the current session." } }, forwardAuthRequest);

  if (options.demo && !options.production) {
    app.get("/api/auth/demo/users", { schema: { description: "Lists demo user profiles." } },
      async () => listDemoUsers(options.db));
    app.post("/api/auth/demo/sign-in", {
      schema: { description: "Signs in as a seeded demo user.", body: demoSignInBody },
    }, forwardAuthRequest);
  }

  return sessionReader;
}
