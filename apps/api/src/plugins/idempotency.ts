// Tekrar güvenliği (ADR-038): yazma uçları `Idempotency-Key` başlığıyla gelirse işi core'daki idempotent() ile sarar.
// Aynı kullanıcı + anahtar tekrar gelirse işlem yeniden yapılmaz, ilk cevap döner ve `idempotent-replayed: true` eklenir.
// Başlık yoksa istek her zamanki gibi işlenir.
import { IDEMPOTENCY_HEADER, IDEMPOTENCY_REPLAYED_HEADER, RepoError, idempotencyKey } from "@lokale/contracts";
import { idempotent, type CoreContext } from "@lokale/core";
import type { FastifyReply, FastifyRequest } from "fastify";

export async function runIdempotent<T>(
  core: CoreContext,
  request: FastifyRequest,
  reply: FastifyReply,
  userId: string,
  run: () => Promise<T>,
): Promise<T> {
  const raw = request.headers[IDEMPOTENCY_HEADER];
  if (raw === undefined) return run();
  const parsed = idempotencyKey.safeParse(Array.isArray(raw) ? raw[0] : raw);
  if (!parsed.success) throw new RepoError("VALIDATION", parsed.error.issues[0]?.message ?? "Idempotency-Key geçersiz.");

  const { result, replayed } = await idempotent(
    core,
    { userId, key: parsed.data, method: request.method, path: request.url.split("?")[0]!, body: request.body ?? null },
    run,
  );
  if (replayed) reply.header(IDEMPOTENCY_REPLAYED_HEADER, "true");
  return result;
}
