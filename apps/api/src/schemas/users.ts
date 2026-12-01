import { PERSON_COLORS, TOPICS, type LocalSummary, type User } from "@lokale/contracts";
import { z } from "zod";

const publicUser = z.object({
  id: z.string(),
  name: z.string(),
  color: z.enum(PERSON_COLORS),
  avatarUrl: z.string().nullable(),
  homeCity: z.string(),
  homeDistrict: z.string().nullable(),
  verified: z.boolean(),
});

export const localSummary = publicUser.extend({
  medianResponseMinutes: z.number().int().nullable(),
}) satisfies z.ZodType<LocalSummary>;

export const userResponse = publicUser.extend({
  interests: z.array(z.enum(TOPICS)),
  dailyLimit: z.number().int(),
  createdAt: z.number().int(),
}) satisfies z.ZodType<User>;
