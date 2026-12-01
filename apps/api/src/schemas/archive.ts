import { BUDGETS, TOPICS, type ArchivedAnswer } from "@lokale/contracts";
import { z } from "zod";
import { answerResponse } from "@/schemas/questions";
import { localSummary } from "@/schemas/users";

export const archivedAnswer = z.object({
  questionId: z.string(),
  questionText: z.string(),
  topic: z.enum(TOPICS),
  budget: z.enum(BUDGETS),
  district: z.string().nullable(),
  answer: answerResponse,
  local: localSummary,
  usefulCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<ArchivedAnswer>;
