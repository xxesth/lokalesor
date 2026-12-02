export type AccountEmail = { to: string; subject: string; text: string };
export type SendAccountEmail = (message: AccountEmail) => Promise<void>;

async function sendJson(url: URL | string, body: object, authorization?: string) {
  const headers = new Headers({ "Content-Type": "application/json" });
  if (authorization) headers.set("Authorization", authorization);
  const response = await fetch(url, {
    method: "POST", headers, body: JSON.stringify(body),
    redirect: "error", signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error(`Mail delivery returned HTTP ${response.status}.`);
  await response.body?.cancel();
}

export function createAccountMailer(env: NodeJS.ProcessEnv, production: boolean): SendAccountEmail | undefined {
  const key = env.RESEND_API_KEY?.trim();
  const from = env.AUTH_EMAIL_FROM?.trim();
  if (key && from) {
    return (message) => sendJson("https://api.resend.com/emails", { ...message, from }, `Bearer ${key}`);
  }
  const mailpit = !production && env.AUTH_MAILPIT_URL?.trim();
  if (mailpit) {
    const url = new URL("/api/v1/send", mailpit);
    if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.protocol !== "http:") {
      throw new Error("AUTH_MAILPIT_URL yerel bir HTTP adresi olmalı.");
    }
    return ({ to, subject, text }) => sendJson(url, {
      From: { Email: from || "hesap@lokalesor.test" },
      To: [{ Email: to }], Subject: subject, Text: text,
    });
  }
  if (production || key) throw new Error("Hesap e-postaları için RESEND_API_KEY ve AUTH_EMAIL_FROM gerekli.");
  return undefined;
}
