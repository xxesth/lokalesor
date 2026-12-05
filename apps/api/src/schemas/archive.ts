import { BUDGETS, TOPICS, type AnswerSummary, type ArchivedAnswer, type SimilarAnswers } from "@lokale/contracts";
import { z } from "zod";
import { answerLikesResponse, answerResponse } from "@/schemas/questions";
import { localSummary } from "@/schemas/users";

export const archivedAnswer = z.object({
  questionId: z.string(),
  questionText: z.string(),
  topic: z.enum(TOPICS),
  budget: z.enum(BUDGETS),
  district: z.string().nullable(),
  answer: answerResponse,
  local: localSummary,
  ...answerLikesResponse.shape,
}) satisfies z.ZodType<ArchivedAnswer>;

const similarAnswer = archivedAnswer.extend({ similarity: z.number().min(-1).max(1).nullable() });
export const similarAnswers = z.object({
  items: z.array(similarAnswer),
  duplicate: similarAnswer.nullable(),
}) satisfies z.ZodType<SimilarAnswers>;

export const answerSummary = z.object({
  text: z.string(),
  sentences: z.array(z.object({ text: z.string(), sources: z.array(z.string()) })),
  sources: z.array(z.string()),
  model: z.string(),
}) satisfies z.ZodType<AnswerSummary>;
