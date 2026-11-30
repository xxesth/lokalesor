import { REPO_ERROR_CODES, ROUTES, RepoError, type Session, type User } from "@lokale/contracts";
import { z } from "zod";
import type { AuthPort } from "../repository";

const errorBody = z.object({ code: z.enum(REPO_ERROR_CODES), message: z.string() });

async function request(path: string, method = "GET", body?: object): Promise<Response> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    ...(body === undefined ? {} : {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  }).catch(() => { throw new Error("Oturum sunucusuna ulaşılamadı. Tekrar dene."); });

  if (response.ok) return response;

  const error = errorBody.safeParse(await response.json().catch(() => null));
  if (error.success) throw new RepoError(error.data.code, error.data.message);
  throw new Error(`Oturum isteği başarısız oldu (HTTP ${response.status}).`);
}

async function json<T>(path: string, method?: string, body?: object): Promise<T> {
  const response = await request(path, method, body);
  return response.json().catch(() => { throw new Error("Oturum sunucusundan geçersiz bir yanıt geldi."); });
}

export const httpAuth: AuthPort = {
  listDemoUsers: () => json<User[]>("/api/auth/demo/users"),
  signInAsDemoUser: (userId) => json<Session>("/api/auth/demo/sign-in", "POST", { userId }),
  getSession: () => json<Session | null>(ROUTES.getSession.path, ROUTES.getSession.method),
  setCurrentCity: (currentCity) => json<Session>(ROUTES.updateSession.path, ROUTES.updateSession.method, { currentCity }),
  setRoleOverride: (roleOverride) => json<Session>(ROUTES.updateSession.path, ROUTES.updateSession.method, { roleOverride }),
  async signOut() {
    await request("/api/auth/sign-out", "POST");
  },
};
