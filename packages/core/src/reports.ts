import { RepoError, type Id, type ReportInput } from "@lokale/contracts";
import { answers, reports, users } from "@lokale/db";
import { and, eq, sql } from "drizzle-orm";
import type { CoreContext } from "./context";
import { newId } from "./ids";
import { withTx } from "./tx";

export async function report(ctx: CoreContext, actorId: Id, input: ReportInput): Promise<void> {
  await withTx(ctx, async (tx) => {
    // The transaction-scoped lock serializes submissions of the same report.
    const key = JSON.stringify(["report", actorId, input.targetType, input.targetId, input.reason, input.description]);
    await tx.db.execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
    const [existing] = await tx.db.select({ id: reports.id }).from(reports).where(and(
      eq(reports.reporterId, actorId), eq(reports.targetType, input.targetType), eq(reports.targetId, input.targetId),
      eq(reports.reason, input.reason), eq(reports.description, input.description),
    )).limit(1);
    if (existing) return;

    const [target] = input.targetType === "user"
      ? await tx.db.select({ id: users.id }).from(users).where(eq(users.id, input.targetId))
      : await tx.db.select({ id: answers.id }).from(answers).where(eq(answers.id, input.targetId));
    if (!target) throw new RepoError("NOT_FOUND", "Şikâyet etmek istediğin kullanıcı veya cevap bulunamadı.");

    await tx.db.insert(reports).values({ id: newId(), reporterId: actorId, ...input, createdAt: new Date(tx.now) });
  });
}
