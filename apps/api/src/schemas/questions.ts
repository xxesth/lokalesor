import {
  ASSIGNMENT_STATUSES, BUDGETS, PERSON_COLORS, QUESTION_STATUSES, SYSTEM_MESSAGE_KINDS, TOPICS,
  type Answer, type InboxView, type PoolItem, type QuestionSummary, type QuestionThread,
} from "@lokale/contracts";
import { z } from "zod";

const question = z.object({
  id: z.string(),
  touristId: z.string(),
  city: z.string(),
  district: z.string().nullable(),
  text: z.string(),
  topic: z.enum(TOPICS),
  budget: z.enum(BUDGETS),
  status: z.enum(QUESTION_STATUSES),
  attemptCount: z.number().int(),
  currentAssignmentId: z.string().nullable(),
  createdAt: z.number().int(),
});

const assignment = z.object({
  id: z.string(),
  questionId: z.string(),
  localId: z.string(),
  attempt: z.number().int(),
  assignedAt: z.number().int(),
  deadline: z.number().int(),
  status: z.enum(ASSIGNMENT_STATUSES),
  resolvedAt: z.number().int().nullable(),
});

export const localSummary = z.object({
  id: z.string(),
  name: z.string(),
  color: z.enum(PERSON_COLORS),
  avatarUrl: z.string().nullable(),
  homeCity: z.string(),
  homeDistrict: z.string().nullable(),
  verified: z.boolean(),
  medianResponseMinutes: z.number().int().nullable(),
});
const assignmentWithLocal = assignment.extend({ local: localSummary });

export const answerResponse = z.object({
  id: z.string(),
  questionId: z.string(),
  localId: z.string(),
  text: z.string(),
  templateId: z.string().nullable(),
  archived: z.boolean(),
  createdAt: z.number().int(),
}) satisfies z.ZodType<Answer>;

const systemMessage = z.object({
  id: z.string(),
  questionId: z.string(),
  kind: z.enum(SYSTEM_MESSAGE_KINDS),
  text: z.string(),
  createdAt: z.number().int(),
});

const rating = z.object({
  id: z.string(),
  answerId: z.string(),
  touristId: z.string(),
  useful: z.boolean().nullable(),
  upToDate: z.boolean().nullable(),
  trustworthy: z.boolean().nullable(),
  createdAt: z.number().int(),
});

export const questionSummary = z.object({
  question,
  currentAssignment: assignmentWithLocal.nullable(),
}) satisfies z.ZodType<QuestionSummary>;

export const questionThread = questionSummary.extend({
  asker: z.object({ name: z.string(), color: z.enum(PERSON_COLORS) }),
  assignments: z.array(assignmentWithLocal),
  items: z.array(z.discriminatedUnion("type", [
    z.object({ type: z.literal("system"), message: systemMessage }),
    z.object({ type: z.literal("answer"), answer: answerResponse, local: localSummary }),
  ])),
  myRating: rating.nullable(),
}) satisfies z.ZodType<QuestionThread>;

export const inboxResponse = z.object({
  pending: z.array(z.object({ assignment, question, touristName: z.string(), touristColor: z.enum(PERSON_COLORS) })),
  answeredToday: z.array(z.object({ answer: answerResponse, question, touristName: z.string(), responseMinutes: z.number().int() })),
  capacity: z.object({ used: z.number().int(), limit: z.number().int() }),
}) satisfies z.ZodType<InboxView>;

export const poolItemResponse = z.object({
  question,
  touristName: z.string(),
  touristColor: z.enum(PERSON_COLORS),
  pooledAt: z.number().int(),
}) satisfies z.ZodType<PoolItem>;
