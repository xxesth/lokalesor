import type { Topic } from "@lokale/contracts";
import { httpRequest } from "./http-request";

type Credentials = { email: string; password: string };
type Registration = Credentials & {
  name: string;
  homeCity: string;
  homeDistrict?: string;
  interests: Topic[];
  dailyLimit: number;
};

function post(path: string, body: object): Promise<void> {
  return httpRequest({ method: "POST", path: `/api/auth/${path}` }, { body });
}

export const accountAuth = {
  signIn: (body: Credentials) => post("sign-in/email", body),
  signUp: (body: Registration) => post("sign-up/email", body),
  verifyEmail: (token: string) => post("verify-email", { token }),
  resendVerification: (email: string) => post("send-verification-email", { email }),
  requestPasswordReset: (email: string) => post("request-password-reset", { email }),
  resetPassword: (token: string, newPassword: string) => post("reset-password", { token, newPassword }),
};
