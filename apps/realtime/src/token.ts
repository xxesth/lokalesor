// Bağlantı token'ı (ADR-019): api imzalar (core/realtime-token.ts), burada sadece imza ve süre doğrulanır.
// Veritabanına gidilmez; bu yüzden realtime yatayda serbestçe çoğaltılabilir.
import { jwtVerify } from "jose";

export function secretKey(secret: string): Uint8Array {
  if (secret.length < 32) throw new Error("REALTIME_TOKEN_SECRET en az 32 karakter olmalı.");
  return new TextEncoder().encode(secret);
}

/** Geçerliyse kullanıcı id'si (sub), değilse null. */
export async function verifyRealtimeToken(key: Uint8Array, token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
