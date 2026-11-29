import { channel, type AskQuestionInput, type Id, type QuestionSummary } from "@lokale/contracts";
import { assignments, questions, users, type Db } from "@lokale/db";
import { DAY } from "@lokale/domain";
import { and, desc, eq } from "drizzle-orm";
import { assignNext } from "./assignments";
import type { CoreContext, Runtime } from "./context";
import { newId } from "./ids";
import { medianForUserSince, roundedMedian, toLocalSummary } from "./local-summary";
import { toAssignment, toQuestion, toUser } from "./mappers";
import { withTx } from "./tx";

async function readSummaries(
  db: Pick<Db, "select">,
  actorId: Id,
  runtime: Pick<Runtime, "now" | "cfg">,
  questionId?: Id,
): Promise<QuestionSummary[]> {
  const since = new Date(runtime.now - runtime.cfg.statsWindowDays * DAY);
  const rows = await db
    .select({ question: questions, assignment: assignments, local: users, median: medianForUserSince(since) })
    .from(questions)
    .leftJoin(assignments, and(
      eq(assignments.id, questions.currentAssignmentId),
      eq(assignments.questionId, questions.id),
      eq(assignments.status, "pending"),
    ))
    .leftJoin(users, eq(users.id, assignments.localId))
    .where(and(eq(questions.touristId, actorId), questionId === undefined ? undefined : eq(questions.id, questionId)))
    .orderBy(desc(questions.createdAt), desc(questions.id));

  return rows.map(({ question, assignment, local, median }) => ({
    question: toQuestion(question),
    currentAssignment: assignment && local
      ? { ...toAssignment(assignment), local: toLocalSummary(toUser(local), roundedMedian(median)) }
      : null,
  }));
}

export function askQuestion(ctx: CoreContext, actorId: Id, input: AskQuestionInput): Promise<QuestionSummary> {
  return withTx(ctx, async (tx) => {
    const id = newId();
    await tx.db.insert(questions).values({
      id,
      touristId: actorId,
      city: input.city,
      district: input.district,
      text: input.text,
      topic: input.topic,
      budget: input.budget,
      createdAt: new Date(tx.now),
    });
    await assignNext(tx, id, null);
    tx.publish(channel.notifications(actorId));

    const [summary] = await readSummaries(tx.db, actorId, tx, id);
    if (!summary) throw new Error("The newly created question could not be read.");
    return summary;
  });
}

export async function listMyQuestions(ctx: CoreContext, actorId: Id): Promise<QuestionSummary[]> {
  return readSummaries(ctx.db, actorId, await ctx.runtime.load());
}
