import { RepoError } from "@lokale/contracts";
import { answers, assignments, localStats, questions, ratings, systemMessages, users, type Db, type DbTx } from "@lokale/db";
import { buildDemoSeed, DEMO_HISTORY_TOURIST_ID } from "@lokale/domain";
import { sql } from "drizzle-orm";
import { DEMO_HISTORY_EMAIL, isDemoAccount, seedDemoUsers } from "./sessions";

export async function lockDemoAccounts(db: DbTx) {
  await db.execute(sql`lock table ${users} in share row exclusive mode`);
  const accounts = await db.select({ id: users.id, email: users.email, image: users.image, city: users.homeCity }).from(users);
  if (accounts.some(({ id, email }) => !isDemoAccount(id, email))) {
    throw new RepoError("FORBIDDEN", "Bu işlem yalnızca demo hesaplarının bulunduğu veritabanında çalışır.");
  }
  return accounts;
}

export async function insertDemoScenario(db: DbTx, now: number, restore = false): Promise<void> {
  await seedDemoUsers(db, now, restore);
  await db.insert(users).values({
    id: DEMO_HISTORY_TOURIST_ID, email: DEMO_HISTORY_EMAIL, name: "Demo geçmişi",
    color: "kobalt", homeCity: DEMO_HISTORY_TOURIST_ID,
  }).onConflictDoNothing({ target: users.id });

  const seed = buildDemoSeed(now);
  const pooledAt = new Map(seed.messages.map((message) => [message.questionId, new Date(message.createdAt)]));
  await db.insert(questions).values(seed.questions.map((question) => ({
    ...question, createdAt: new Date(question.createdAt), pooledAt: pooledAt.get(question.id),
  }))).onConflictDoNothing({ target: questions.id });
  await db.insert(assignments).values(seed.assignments.map((assignment) => ({
    ...assignment, assignedAt: new Date(assignment.assignedAt), deadline: new Date(assignment.deadline),
    resolvedAt: assignment.resolvedAt === null ? null : new Date(assignment.resolvedAt),
  }))).onConflictDoNothing({ target: assignments.id });
  await db.insert(answers).values(seed.answers.map((answer) => ({
    ...answer, createdAt: new Date(answer.createdAt), editedAt: answer.editedAt === null ? null : new Date(answer.editedAt),
  }))).onConflictDoNothing({ target: answers.questionId });
  await db.insert(ratings).values(seed.ratings.map((rating) => ({
    ...rating, createdAt: new Date(rating.createdAt),
  }))).onConflictDoNothing();
  await db.insert(systemMessages).values(seed.messages.map((message) => ({
    ...message, createdAt: new Date(message.createdAt),
  }))).onConflictDoNothing({ target: systemMessages.id });
  await db.refreshMaterializedView(localStats).concurrently();
}

export async function seedDemoData(db: Db, now = Date.now()): Promise<void> {
  await db.transaction(async (tx) => {
    await lockDemoAccounts(tx);
    await insertDemoScenario(tx, now);
  });
}
