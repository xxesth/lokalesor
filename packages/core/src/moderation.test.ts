import type { ReportInput } from "@lokale/contracts";
import { questions, reports } from "@lokale/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { submitAnswer } from "./answers";
import { blockUser, listBlocked, unblockUser } from "./blocks";
import { listOpenPool } from "./pool";
import { askQuestion } from "./questions";
import { report } from "./reports";
import { T0, createTestCore, dbAvailable, insertUser, resetDb, truncateAll, type TestCore } from "./test/harness";

const available = await dbAvailable();
const questionInput = {
  city: "istanbul", district: "kadikoy", text: "Where can I find dinner tonight?", topic: "local_food", budget: "low",
} as const;

describe.skipIf(!available)("reports and blocks with PostgreSQL", () => {
  let t: TestCore;
  beforeAll(async () => {
    await resetDb();
    t = createTestCore();
  });
  afterAll(async () => t?.close());
  beforeEach(async () => {
    await truncateAll(t);
    await insertUser(t, { id: "efe", city: "ankara" });
    await insertUser(t, { id: "mert", district: "kadikoy", interests: ["local_food"] });
    await insertUser(t, { id: "nevin", interests: ["local_food"] });
  });

  it("blocks both directions for matching and pool visibility without creating duplicate blocks", async () => {
    await t.handle.db.insert(questions).values({ ...questionInput, id: "pooled", touristId: "efe", status: "open_pool" });
    await Promise.all([blockUser(t.ctx, "mert", "efe"), blockUser(t.ctx, "mert", "efe")]);
    const blocked = await listBlocked(t.ctx, "mert");
    expect(blocked).toEqual([{ user: { id: "efe", name: "Efe", avatarUrl: null, color: "kobalt" }, blockedAt: T0 }]);
    expect(await listBlocked(t.ctx, "efe")).toEqual([]);
    expect(t.published).toHaveLength(1);
    expect(t.published[0]).toEqual(expect.arrayContaining(["pool:istanbul", "pool:ankara"]));
    expect(await listOpenPool(t.ctx, "mert")).toEqual([]);
    expect((await askQuestion(t.ctx, "efe", questionInput)).currentAssignment?.localId).toBe("nevin");

    // A user can only remove a block they created.
    await unblockUser(t.ctx, "efe", "mert");
    expect(await listBlocked(t.ctx, "mert")).toEqual(blocked);
    await Promise.all([unblockUser(t.ctx, "mert", "efe"), unblockUser(t.ctx, "mert", "efe")]);
    expect(await listBlocked(t.ctx, "mert")).toEqual([]);
    expect((await listOpenPool(t.ctx, "mert"))[0]?.question.id).toBe("pooled");
    expect((await askQuestion(t.ctx, "efe", questionInput)).currentAssignment?.localId).toBe("mert");

    await expect(blockUser(t.ctx, "mert", "mert")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(blockUser(t.ctx, "mert", "missing")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("stores one copy of a retried report independently of blocking", async () => {
    const created = await askQuestion(t.ctx, "efe", questionInput);
    const { id } = await submitAnswer(t.ctx, "mert", {
      assignmentId: created.currentAssignment!.id, text: "Try the market near the pier.", templateId: null, archive: false,
    });
    const data: ReportInput = { targetType: "answer", targetId: id, reason: "wrong_info", description: "The market is closed." };
    await Promise.all([report(t.ctx, "efe", data), report(t.ctx, "efe", data)]);
    await expect(blockUser(t.ctx, "efe", "missing")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await t.handle.db.select().from(reports)).toMatchObject([{ ...data, reporterId: "efe", status: "open" }]);
    expect(await listBlocked(t.ctx, "efe")).toEqual([]);

    await report(t.ctx, "efe", { targetType: "user", targetId: "mert", reason: "spam", description: "" });
    await expect(report(t.ctx, "efe", { ...data, targetId: "missing" })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await t.handle.db.select().from(reports)).toHaveLength(2);
  });
});
