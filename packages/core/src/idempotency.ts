// Tekrar güvenliği (ADR-038). Yazma isteği Idempotency-Key ile gelirse:
// 1. Anahtar (kullanıcı + anahtar) aynı transaction'da kaydedilir. İş, withTx'in iç içe katılmasıyla bu
//    transaction'ın içinde çalışır: ya ikisi birden kalıcı olur ya hiçbiri. "İş yapıldı ama anahtar yok" ara durumu yok.
// 2. Aynı anahtar tekrar gelirse işlem yeniden yapılmaz, saklanan sonuç döner. Yayın ve kuyruk da tekrar gitmez.
// 3. Aynı anahtarla eşzamanlı iki istek: ikincisi benzersizlik kilidinde ilkini bekler, ilki commit edince saklanan
//    sonucu alır; ilki geri alınırsa (hata) ikincisi işi kendisi yapar.
// 4. İş hata verirse anahtar da geri alınır: tekrar deneme işi baştan yapar (yan etki olmadığı için güvenli).
import { createHash } from "node:crypto";
import { RepoError, type Id } from "@lokale/contracts";
import { idempotencyKeys } from "@lokale/db";
import { and, eq, lt } from "drizzle-orm";
import type { CoreContext } from "./context";
import { withTx } from "./tx";

export interface IdempotencyRequest {
  userId: Id;
  key: string;
  method: string;
  /** sorgu dizgisi olmadan, parametreler dahil (ör. /api/answers/a1) */
  path: string;
  body: unknown;
}

/** Saklanan anahtarların ömrü: istemci bu süre içinde tekrar denerse aynı sonucu alır. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;

/** Anahtar sırası farklı aynı gövde aynı özeti verir. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical((value as Record<string, unknown>)[k])]));
  }
  return value;
}

export function requestHash(method: string, path: string, body: unknown): string {
  return createHash("sha256").update(JSON.stringify([method.toUpperCase(), path, canonical(body ?? null)])).digest("hex");
}

export async function idempotent<T>(
  ctx: CoreContext,
  req: IdempotencyRequest | null,
  run: () => Promise<T>,
): Promise<{ result: T; replayed: boolean }> {
  if (!req) return { result: await run(), replayed: false };
  const hash = requestHash(req.method, req.path, req.body);

  return withTx(ctx, async (tx) => {
    const inserted = await tx.db
      .insert(idempotencyKeys)
      .values({ userId: req.userId, key: req.key, method: req.method.toUpperCase(), path: req.path, requestHash: hash, createdAt: new Date(tx.now) })
      .onConflictDoNothing()
      .returning({ key: idempotencyKeys.key });

    if (!inserted.length) {
      const [saved] = await tx.db
        .select()
        .from(idempotencyKeys)
        .where(and(eq(idempotencyKeys.userId, req.userId), eq(idempotencyKeys.key, req.key)));
      if (!saved) throw new Error("Idempotency anahtarı çakıştı ama okunamadı.");
      if (saved.requestHash !== hash) {
        throw new RepoError("IDEMPOTENCY_KEY_REUSED", "Bu işlem anahtarı başka bir istek için kullanılmış. Yeni işlem için yeni anahtar üret.");
      }
      return { result: saved.response as T, replayed: true };
    }

    const result = await run();
    await tx.db
      .update(idempotencyKeys)
      .set({ response: (result ?? null) as unknown })
      .where(and(eq(idempotencyKeys.userId, req.userId), eq(idempotencyKeys.key, req.key)));
    return { result, replayed: false };
  });
}

/** worker çağırır: ömrü dolan anahtarları siler. */
export async function purgeIdempotencyKeys(ctx: CoreContext, ttlMs = IDEMPOTENCY_TTL_MS): Promise<number> {
  const { now } = await ctx.runtime.load();
  const deleted = await ctx.db
    .delete(idempotencyKeys)
    .where(lt(idempotencyKeys.createdAt, new Date(now - ttlMs)))
    .returning({ key: idempotencyKeys.key });
  return deleted.length;
}
