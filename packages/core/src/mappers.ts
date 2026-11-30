// Veritabanı satırı → sözleşme tipi. Zamanlar Date → epoch ms. E-posta hiçbir zaman dışarı çıkmaz.
import type { Answer, Assignment, Question, Rating, SystemMessage, User } from "@lokale/contracts";
import type { answers, assignments, questions, ratings, systemMessages, users } from "@lokale/db";
import { sql } from "drizzle-orm";

type UserRow = typeof users.$inferSelect;
type QuestionRow = typeof questions.$inferSelect;
type AssignmentRow = typeof assignments.$inferSelect;

const ms = (d: Date) => d.getTime();
const msOrNull = (d: Date | null) => (d ? d.getTime() : null);

export function toUser(r: UserRow): User {
  return {
    id: r.id,
    name: r.name,
    color: r.color,
    avatarUrl: r.image,
    homeCity: r.homeCity,
    homeDistrict: r.homeDistrict,
    interests: r.interests,
    verified: r.verified,
    dailyLimit: r.dailyLimit,
    createdAt: ms(r.createdAt),
  };
}

export function toQuestion(r: QuestionRow): Question {
  return {
    id: r.id,
    touristId: r.touristId,
    city: r.city,
    district: r.district,
    text: r.text,
    topic: r.topic,
    budget: r.budget,
    status: r.status,
    attemptCount: r.attemptCount,
    currentAssignmentId: r.currentAssignmentId,
    createdAt: ms(r.createdAt),
  };
}

export function toAssignment(r: AssignmentRow): Assignment {
  return {
    id: r.id,
    questionId: r.questionId,
    localId: r.localId,
    attempt: r.attempt,
    assignedAt: ms(r.assignedAt),
    deadline: ms(r.deadline),
    status: r.status,
    resolvedAt: msOrNull(r.resolvedAt),
  };
}

// Read through JSON while the edited_at migration rolls out independently.
export const answerEditedAt = sql<number | null>`(extract(epoch from (to_jsonb(answers)->>'edited_at')::timestamptz) * 1000)::float8`;

export function toAnswer(row: typeof answers.$inferSelect, editedAt: number | null = null): Answer {
  return { ...row, createdAt: ms(row.createdAt), editedAt: editedAt === null ? null : Math.trunc(editedAt) };
}

export function toSystemMessage(row: typeof systemMessages.$inferSelect): SystemMessage {
  return { ...row, createdAt: ms(row.createdAt) };
}

export function toRating(row: typeof ratings.$inferSelect): Rating {
  return { ...row, createdAt: ms(row.createdAt) };
}
