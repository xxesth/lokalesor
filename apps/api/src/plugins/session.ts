import { RepoError, sessionPatch, type Session, type User } from "@lokale/contracts";
import { DEMO_START_CITY, findSessionUser } from "@lokale/core";
import type { Db } from "@lokale/db";
import { fromNodeHeaders } from "better-auth/node";
import type { FastifyRequest } from "fastify";
import type { Auth } from "@/auth";

declare module "fastify" {
  interface FastifyRequest {
    user: User | null;
  }
}

export function createSessionReader(auth: Auth, db: Db) {
  async function read(request: FastifyRequest): Promise<{ id: string; session: Session } | null> {
    const authSession = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
      query: { disableRefresh: true },
    });
    if (!authSession) return null;
    const user = await findSessionUser(db, authSession.user.id);
    if (!user) return null;
    request.user = user;

    return {
      id: authSession.session.id,
      session: {
        user,
        currentCity: authSession.session.currentCity ?? DEMO_START_CITY,
        roleOverride: sessionPatch.shape.roleOverride.unwrap().parse(authSession.session.roleOverride ?? null),
      },
    };
  }

  return {
    read,
    async require(request: FastifyRequest) {
      const session = await read(request);
      if (!session) throw new RepoError("UNAUTHENTICATED", "Sign in to continue.");
      return session;
    },
  };
}
