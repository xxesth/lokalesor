import { ROUTES } from "@lokale/contracts";
import type { AuthPort } from "../repository";
import { httpRequest } from "./http-request";

export const httpAuth: AuthPort = {
  listDemoUsers: () => httpRequest({ method: "GET", path: "/api/auth/demo/users" }),
  signInAsDemoUser: (userId) => httpRequest({ method: "POST", path: "/api/auth/demo/sign-in" }, { body: { userId } }),
  getSession: () => httpRequest(ROUTES.getSession),
  setCurrentCity: (currentCity) => httpRequest(ROUTES.updateSession, { body: { currentCity } }),
  setRoleOverride: (roleOverride) => httpRequest(ROUTES.updateSession, { body: { roleOverride } }),
  async signOut() {
    await httpRequest({ method: "POST", path: "/api/auth/sign-out" });
  },
};
