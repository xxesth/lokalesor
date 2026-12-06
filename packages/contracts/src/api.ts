import { z } from "zod";
import { BUDGETS, PERSON_COLORS, REPORT_REASONS, ROLES, TOPICS } from "./enums";

const id = z.string().min(1);
const city = z.string().min(1);
const district = z.string().min(1).nullable();

export const LIST_PAGE_SIZE = 20;
export const NOTIFICATION_PAGE_SIZE = LIST_PAGE_SIZE;
const pageLimit = z.coerce.number().int().min(1).max(50);
export const listPageQuery = z.object({
  cursor: z.string().min(1).max(512).optional(),
  limit: pageLimit.optional(),
});
export const notificationQuery = listPageQuery.extend({ limit: pageLimit.default(NOTIFICATION_PAGE_SIZE) });
export type NotificationQuery = Partial<z.output<typeof notificationQuery>>;

export type ListPageQuery = z.output<typeof listPageQuery>;
export const myQuestionsQuery = listPageQuery.extend({ status: z.enum(["waiting", "answered"]).optional() });
export type MyQuestionsQuery = z.output<typeof myQuestionsQuery>;

export const itineraryInput = z.strictObject({
  title: z.string().trim().min(3, "Başlık en az 3 karakter olmalı.").max(100, "Başlık en fazla 100 karakter olabilir.")
    .refine((text) => !text.includes("\0"), "Başlık geçersiz karakter içeriyor."),
  text: z.string().trim().min(10, "Rotanı en az 10 karakterle anlat.").max(3000, "Rota en fazla 3000 karakter olabilir.")
    .refine((text) => !text.includes("\0"), "Rota geçersiz karakter içeriyor."),
});
export type ItineraryInput = z.infer<typeof itineraryInput>;

export const itineraryQuery = z.union([
  listPageQuery.extend({ city, localId: z.never().optional() }),
  listPageQuery.extend({ localId: id, city: z.never().optional() }),
]);
export type ItineraryQuery = z.infer<typeof itineraryQuery>;

export function listPageResponse<T extends z.ZodType>(item: T) {
  return z.object({ items: z.array(item), nextCursor: z.string().nullable() });
}

export const touristStatsResponse = z.object({
  asked: z.number().int(), answered: z.number().int(), waiting: z.number().int(), cities: z.array(city),
});
export type TouristStatsResponse = z.output<typeof touristStatsResponse>;

const dateCursorSchema = z.tuple([
  z.iso.datetime({ precision: 6 }).refine((date) => !date.startsWith("0000-")),
  z.string().min(1).refine((value) => !value.includes("\0")),
]);

export function encodeDateCursor(createdAt: string, id: string): string {
  return JSON.stringify([createdAt, id]);
}

export function decodeDateCursor(cursor: string): [string, string] | null {
  try {
    const parsed = dateCursorSchema.safeParse(JSON.parse(cursor) as unknown);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export { decodeDateCursor as decodeNotificationCursor, encodeDateCursor as encodeNotificationCursor };

// --- İstek şemaları (tipler z.infer ile türetilir) ---

export const askQuestionInput = z.object({
  city,
  district,
  text: z.string().trim().min(10, "Soru en az 10 karakter olmalı.").max(500),
  topic: z.enum(TOPICS),
  budget: z.enum(BUDGETS),
});
export type AskQuestionInput = z.infer<typeof askQuestionInput>;

export const submitAnswerInput = z.object({
  assignmentId: id,
  text: z.string().trim().min(5, "Cevap en az 5 karakter olmalı.").max(2000),
  templateId: z.string().nullable(),
  archive: z.boolean(),
});
export type SubmitAnswerInput = z.infer<typeof submitAnswerInput>;

/** PATCH /api/answers/:id. Sadece cevabı yazan lokal. `text` değişirse `editedAt` dolar (ADR-033). */
export const answerPatch = z
  .object({
    archived: z.boolean().optional(),
    text: submitAnswerInput.shape.text.optional(),
  })
  .refine((p) => p.archived !== undefined || p.text !== undefined, "En az bir alan gönder.");
export type AnswerPatch = z.infer<typeof answerPatch>;

/** Avatar yükleme sınırları (ADR-034). Sunucu EXIF/konum verisini siler. */
export const AVATAR_MAX_BYTES = 1024 * 1024;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const avatarResponse = z.object({ avatarUrl: z.string() });
export type AvatarResponse = z.infer<typeof avatarResponse>;

export const rateAnswerInput = z.object({
  answerId: id,
  useful: z.boolean().nullable(),
  upToDate: z.boolean().nullable(),
  trustworthy: z.boolean().nullable(),
});
export type RateAnswerInput = z.infer<typeof rateAnswerInput>;

export const reportInput = z.object({
  targetType: z.enum(["user", "answer"]),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  description: z.string().max(1000),
});
export type ReportInput = z.infer<typeof reportInput>;

export const settingsPatch = z.object({
  dailyLimit: z.number().int().min(1).max(5).optional(),
  homeDistrict: district.optional(),
  interests: z.array(z.enum(TOPICS)).optional(),
  /** Eski mesaj ve bildirim metinleri eski adla kalır (ADR-033). */
  name: z.string().trim().min(2).max(60).optional(),
  color: z.enum(PERSON_COLORS).optional(),
});
export type SettingsPatch = z.infer<typeof settingsPatch>;

export const similarQuery = z.object({
  city,
  text: z.string(),
  topic: z.enum(TOPICS).optional(),
});
export type SimilarQuery = z.infer<typeof similarQuery>;

/** POST /api/answers/summary: benzer cevaplar listesindeki cevapların özeti (ADR-039). */
export const summaryInput = z.object({
  question: z.string().trim().min(10).max(500),
  /** listede gösterilen arşiv cevaplarının id'leri, gösterim sırasıyla */
  answerIds: z.array(id).min(1).max(5),
});
export type SummaryInput = z.infer<typeof summaryInput>;

export const popularQuery = z.object({
  city,
  topic: z.enum(TOPICS).optional(),
  budget: z.enum(BUDGETS).optional(),
  cursor: z.string().min(1).max(512).optional(),
});
export type PopularQuery = z.infer<typeof popularQuery>;

export const sessionPatch = z.object({
  currentCity: city.optional(),
  roleOverride: z.enum(ROLES).nullable().optional(),
});
export type SessionPatch = z.infer<typeof sessionPatch>;

export const poolAnswerInput = z.object({
  questionId: id,
  text: submitAnswerInput.shape.text,
  templateId: z.string().nullable(),
  archive: z.boolean(),
});
export type PoolAnswerInput = z.infer<typeof poolAnswerInput>;

export const blockUserInput = z.object({ userId: id });
export type BlockUserInput = z.infer<typeof blockUserInput>;

/**
 * Tekrar güvenliği (ADR-038). İstemci her yeni yazma işlemi için bir anahtar (UUID) üretir ve tekrar denemede
 * AYNI anahtarı gönderir. Sunucu ilk sonucu saklar: tekrar eden istek işlemi yeniden yapmaz, aynı cevabı alır
 * (cevapta `idempotent-replayed: true`). Aynı anahtar farklı gövdeyle gelirse IDEMPOTENCY_KEY_REUSED (422).
 * Başlık isteğe bağlıdır; yoksa istek her seferinde yeniden işlenir.
 */
export const IDEMPOTENCY_HEADER = "idempotency-key";
export const IDEMPOTENCY_REPLAYED_HEADER = "idempotent-replayed";
export const idempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{8,128}$/, "Idempotency-Key 8-128 karakter olmalı: harf, rakam, - ve _.");

/** Realtime token ömrü (ADR-019). */
export const REALTIME_TOKEN_TTL_MS = 5 * 60_000;

/** POST /api/realtime/token cevabı. expiresAt epoch ms. */
export const realtimeTokenResponse = z.object({ token: z.string(), expiresAt: z.number() });
export type RealtimeTokenResponse = z.infer<typeof realtimeTokenResponse>;

// --- REST uç noktaları (Faz 2: api doğrular, HttpAdapter çağırır) ---

export const ROUTES = {
  findSimilarAnswers: { method: "GET", path: "/api/questions/similar" },
  /** özet yoksa (model kapalı ya da çekindi) 204 */
  summarizeAnswers: { method: "POST", path: "/api/answers/summary" },
  listPopular: { method: "GET", path: "/api/archive/popular" },
  listAvailableLocals: { method: "GET", path: "/api/locals/available" },
  askQuestion: { method: "POST", path: "/api/questions" },
  listMyQuestions: { method: "GET", path: "/api/questions/mine" },
  getMyQuestionStats: { method: "GET", path: "/api/questions/mine/stats" },
  getQuestionThread: { method: "GET", path: "/api/questions/:id" },
  rateAnswer: { method: "POST", path: "/api/answers/:id/rating" },
  likeAnswer: { method: "POST", path: "/api/answers/:id/like" },
  getInbox: { method: "GET", path: "/api/inbox" },
  submitAnswer: { method: "POST", path: "/api/answers" },
  declineAssignment: { method: "POST", path: "/api/assignments/:id/decline" },
  listMyArchive: { method: "GET", path: "/api/me/archive" },
  updateAnswer: { method: "PATCH", path: "/api/answers/:id" },
  getLocalProfile: { method: "GET", path: "/api/locals/:id" },
  listItineraries: { method: "GET", path: "/api/itineraries" },
  createItinerary: { method: "POST", path: "/api/itineraries" },
  updateItinerary: { method: "PATCH", path: "/api/itineraries/:id" },
  deleteItinerary: { method: "DELETE", path: "/api/itineraries/:id" },
  listNotifications: { method: "GET", path: "/api/notifications" },
  markNotificationsRead: { method: "POST", path: "/api/notifications/read" },
  updateSettings: { method: "PATCH", path: "/api/me/settings" },
  /** multipart/form-data, alan adı "file" */
  uploadAvatar: { method: "POST", path: "/api/me/avatar" },
  removeAvatar: { method: "DELETE", path: "/api/me/avatar" },
  report: { method: "POST", path: "/api/reports" },
  listOpenPool: { method: "GET", path: "/api/pool" },
  answerFromPool: { method: "POST", path: "/api/pool/:questionId/answer" },
  listBlocked: { method: "GET", path: "/api/me/blocks" },
  blockUser: { method: "POST", path: "/api/me/blocks" },
  unblockUser: { method: "DELETE", path: "/api/me/blocks/:userId" },
  realtimeToken: { method: "POST", path: "/api/realtime/token" },
  getSession: { method: "GET", path: "/api/me/session" },
  updateSession: { method: "PATCH", path: "/api/me/session" },
} as const;
export type RouteName = keyof typeof ROUTES;
