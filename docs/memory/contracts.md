# Sözleşmeler (taslak)

Bu dosya `@lokale/contracts` paketi, web'deki Repository arayüzü ve REST uç noktaları için **taslaktır**. Kod yazılınca bu dosya değil, kodun kendisi tek doğru kaynak olur. Burada sadece özet ve kurallar kalır.
Sözleşme dosyaları:
- `packages/contracts/src/*`: web, api, realtime ve domain ortak kullanır.
- `apps/web/src/data/repository.ts`: istemcinin portu.
Değişiklik talepleri `progress.md` dosyasındaki "Sözleşme talepleri" bölümüne yazılır.

## Faz 2 eklemeleri (2026-11-17, Mali)
- **Açık havuz** (ADR-027): `listOpenPool(): PoolItem[]`, `answerFromPool(PoolAnswerInput): Answer`. Yeni hata kodu `QUESTION_CLOSED` (409). Yeni kanal `pool:{city}`.
- **Engelleme** (ADR-028): `listBlocked(): BlockedUser[]`, `blockUser(userId)`, `unblockUser(userId)`. Eşleştirme, `listAvailableLocals` ve havuz engeli iki yönlü uygular.
- **Realtime:** `RealtimeTokenClaims { sub, exp }`, `realtimeTokenResponse` zod şeması, `REALTIME_TOKEN_TTL_MS`.
- Mock'ta hepsi çalışıyor. Seed'de İstanbul havuzunda iki soru var (Ökkeş ve Taylan soruyor).

## Kodla senkron notları (2026-11-14, Faz 1)
Kod yazılırken taslağa şu eklemeler yapıldı. Kod esas alınır:
- `Session` artık `@lokale/contracts` içinde (`entities.ts`).
- `InboxItem.touristColor: PersonColor` eklendi (avatar için; kişisel bilgi değil).
- `ArchivedAnswer.district` eklendi.
- `DemoControls.getDebugState()` ve `Clock` arayüzü eklendi (`/dev` paneli, ileri sarılabilir saat).
- `SimilarQuery`, `PopularQuery`, `SessionPatch` zod şemaları eklendi.
- `isUrgent(deadline, now, assignedAt?)`: eşik sürenin en fazla %25'i (T = 1 dk iken 15 sn).
- `messages.assigned(name, eta | null)`: `formatEta()` `"~20 dk"` ya da `null` döner, `fallbackEtaText` kaldırıldı.

## Genel kurallar
- **Zaman** epoch milisaniye olarak tutulur (`number`). JSON'a sorunsuz dönüşür ve süre hesabı kolaydır. Biçimlendirme sadece UI'da yapılır.
- **ID'ler** string'dir ve her zaman adapter/sunucu tarafından üretilir.
- **Aktör parametre olarak gönderilmez.** "Ben kimim" bilgisi her zaman oturumdan alınır. `askQuestion(input)` çağrılır, `askQuestion(userId, input)` diye bir imza yoktur. Bu bir güvenlik kuralıdır.
- Her Repository fonksiyonu `Promise` döndürür. Hata durumunda `RepoError` fırlatır.
- Kişisel iletişim bilgisi hiçbir tipte yer almaz.
- İstek girdileri **zod şeması** olarak yazılır. TS tipi `z.infer` ile şemadan türetilir, elle yazılmaz. api bu şemalarla doğrular, web aynı şemalarla tip alır.

## `packages/contracts/src/entities.ts` + `enums.ts`
```ts
export type Id = string;
export type Timestamp = number; // epoch ms

export const TOPICS = ["hidden_gem", "local_food", "budget", "route", "nightlife", "safe_places"] as const;
export type Topic = (typeof TOPICS)[number];

export const BUDGETS = ["low", "mid", "high"] as const; // ₺ ₺₺ ₺₺₺
export type Budget = (typeof BUDGETS)[number];

export type Role = "tourist" | "local";
export type CityId = string;      // "istanbul", "ankara", ...
export type DistrictId = string;  // "kadikoy", "moda", ...

export const PERSON_COLORS = ["kobalt", "safran", "yosun", "erik", "deniz"] as const;
export type PersonColor = (typeof PERSON_COLORS)[number]; // ADR-013

export interface User {
  id: Id;
  name: string;
  color: PersonColor;
  avatarUrl: string | null;
  homeCity: CityId;
  homeDistrict: DistrictId | null;
  interests: Topic[];
  verified: boolean;
  dailyLimit: number;             // 1-5
  createdAt: Timestamp;
}

export interface LocalStats {
  userId: Id;
  medianResponseMinutes: number | null; // son 30 gün; veri yoksa null
  responseRate: number | null;          // 0-1, 24 saat içinde cevaplanan atama oranı
  localScore: number | null;            // 0-100, faydalı oy / değerlendirilen cevap
  answeredCount: number;
  ratedCount: number;
}

export interface LocalSummary {          // kartlarda ve listelerde kullanılır
  id: Id; name: string; color: PersonColor; avatarUrl: string | null;
  homeCity: CityId; homeDistrict: DistrictId | null;
  verified: boolean;
  medianResponseMinutes: number | null;
}

export interface LocalProfile extends LocalSummary {
  stats: LocalStats;
  progress: LocalProgress;
  topics: Topic[];
  recentAnswers: ArchivedAnswer[];
}

export interface LocalProgress {
  xp: number;        // toplam XP
  level: number;     // 1'den başlar
  levelXp: number;   // bu seviyede kazanılan XP
  xpPerLevel: number;
  badges: LocalBadge[]; // kazanılmış rozetler
}

export type QuestionStatus = "pending" | "assigned" | "answered" | "open_pool";

export interface Question {
  id: Id;
  touristId: Id;
  city: CityId;
  district: DistrictId | null;
  text: string;
  topic: Topic;
  budget: Budget;
  status: QuestionStatus;
  attemptCount: number;
  currentAssignmentId: Id | null;
  createdAt: Timestamp;
}

export type AssignmentStatus =
  | "pending"
  | "answered"
  | "expired"       // T doldu
  | "declined";     // lokal "Bilmiyorum, sıradakine geçsin" dedi

export interface Assignment {
  id: Id;
  questionId: Id;
  localId: Id;
  attempt: number;                // 1..maxAttempts
  assignedAt: Timestamp;
  deadline: Timestamp;            // assignedAt + T
  status: AssignmentStatus;
  resolvedAt: Timestamp | null;
}

export interface Answer {
  id: Id;
  questionId: Id;
  localId: Id;
  text: string;
  templateId: string | null;
  archived: boolean;
  createdAt: Timestamp;
  editedAt: Timestamp | null;     // metin düzenlendiyse "düzenlendi" (ADR-033)
}

export interface Rating {
  id: Id;
  answerId: Id;
  touristId: Id;
  useful: boolean | null;         // üç ölçüt bağımsız, boş bırakılabilir (null)
  upToDate: boolean | null;
  trustworthy: boolean | null;
  createdAt: Timestamp;
}

export type SystemMessageKind = "assigned" | "reassigned" | "open_pool" | "answered";

export interface SystemMessage {
  id: Id;
  questionId: Id;
  kind: SystemMessageKind;
  text: string;                   // domain/messages.ts üretir
  createdAt: Timestamp;
}

export type NotificationKind =
  // turiste
  | "question_assigned"     // "Sorun X'e iletildi"
  | "question_reassigned"   // "Sorun X'e yönlendirildi"
  | "answer_received"       // "X soruna cevap verdi"
  // lokale
  | "new_question"          // "Yeni bir soru var: Konu – Semt. … N dk'n var." (Cevapla butonlu)
  | "assignment_expired"    // "Soru bir sonraki lokale yönlendirildi."
  | "answer_rated"          // "X cevabını faydalı buldu"
  | "badge_earned";         // "Yeni bir rozet kazandın!"

export interface Notification {
  id: Id;
  userId: Id;
  kind: NotificationKind;
  actor: LocalSummary | null;     // insan kaynaklıysa avatar, null ise sistem ikonu
  questionId: Id;
  text: string;
  read: boolean;
  createdAt: Timestamp;
}

export interface Report {
  id: Id;
  reporterId: Id;
  targetType: "user" | "answer";
  targetId: Id;
  reason: "spam" | "wrong_info" | "rude" | "personal_info" | "other";
  description: string;
  status: "open" | "resolved";
  createdAt: Timestamp;
}

// --- Görünüm modelleri (Repository bunları döndürür) ---

export interface AnswerLikes { usefulCount: number; likedByMe: boolean }

export type ThreadItem =
  | { type: "system"; message: SystemMessage }
  | ({ type: "answer"; answer: Answer; local: LocalSummary } & AnswerLikes);

export interface AssignmentWithLocal extends Assignment {
  local: LocalSummary;
}

export interface QuestionThread {
  question: Question;
  asker: { name: string; color: PersonColor };
  items: ThreadItem[];                     // zamana göre sıralı
  assignments: AssignmentWithLocal[];      // QuestionJourney segmentleri, attempt sırasına göre
  currentAssignment: AssignmentWithLocal | null; // geri sayım + ilerleme çubuğu
  myRating: Rating | null;
}

export interface QuestionSummary {         // ActiveQuestionCard
  question: Question;
  currentAssignment: AssignmentWithLocal | null;
}

export interface InboxItem {
  assignment: Assignment;
  question: Question;
  touristName: string;            // sadece ad
}

export interface AnsweredItem {   // "Bugün cevapladıkların"
  question: Question;
  answer: Answer;
  touristName: string;
  responseMinutes: number;
}

export interface Capacity { used: number; limit: number; }

export interface InboxView {      // gelen kutusu tek çağrıda yüklenir
  pending: InboxItem[];           // deadline'a göre artan
  answeredToday: AnsweredItem[];
  capacity: Capacity;
}

export interface ArchivedAnswer extends AnswerLikes {
  questionId: Id;
  questionText: string;
  topic: Topic;
  budget: Budget;
  answer: Answer;
  local: LocalSummary;
}

// ADR-039: anlamsal arama ve kaynaklı özet
export interface SimilarAnswer extends ArchivedAnswer { similarity: number | null } // 0-1; tam metne düştüyse null
export interface SimilarAnswers { items: SimilarAnswer[]; duplicate: SimilarAnswer | null } // duplicate → "Bu soru daha önce soruldu"
export interface AnswerSummary {
  text: string;                                   // cümle sonlarında [n] (n: answerIds sırası)
  sentences: { text: string; sources: Id[] }[];   // her cümlenin dayandığı cevaplar
  sources: Id[];
  model: string;                                  // şeffaflık: özeti hangi model yazdı
}
```

## `packages/contracts/src/api.ts`: istek şemaları
Aşağıdaki tipler zod şeması olarak yazılır (`AskQuestionInput = z.infer<typeof askQuestionInput>`).
```ts
export interface AskQuestionInput {
  city: CityId; district: DistrictId | null;
  text: string;                   // 10-500 karakter
  topic: Topic; budget: Budget;
}
export interface SubmitAnswerInput {
  assignmentId: Id; text: string; templateId: string | null; archive: boolean;
}
export interface RateAnswerInput {
  answerId: Id; useful: boolean | null; upToDate: boolean | null; trustworthy: boolean | null;
}
export interface ReportInput {
  targetType: "user" | "answer"; targetId: Id;
  reason: Report["reason"]; description: string;
}
export interface SettingsPatch {
  dailyLimit?: number;            // 1-5
  homeDistrict?: DistrictId | null; interests?: Topic[];
  name?: string;                  // 2-60, trim (ADR-033)
  color?: PersonColor;
}
export interface AnswerPatch {    // en az biri dolu
  archived?: boolean;
  text?: string;                  // 5-2000; değişirse editedAt = now
}
// Avatar (ADR-034): AVATAR_MAX_BYTES = 1 MB, AVATAR_MIME_TYPES = jpeg | png | webp
```

## `packages/contracts/src/channels.ts`
```ts
export type Channel =
  | `question:${Id}`
  | `inbox:${Id}`
  | `notifications:${Id}`
  | `pool:${CityId}`;

export interface ChannelEvent {
  channel: Channel;
  type: "changed";                // sinyal; veri taşımaz
  at: Timestamp;
}
// Redis kanal adı: `evt:${Channel}`
```

## REST uç noktaları (`ROUTES`, `packages/contracts/src/api.ts`)
Bütün uç noktalar `/api` altında. Aktör her zaman oturumdan alınır.

| Repository fonksiyonu | Yöntem ve yol | Cevap |
|---|---|---|
| `findSimilarAnswers` | `GET /api/questions/similar?city&text&topic` | `SimilarAnswers` |
| `summarizeAnswers` | `POST /api/answers/summary` `{ question, answerIds }` | `AnswerSummary` ya da 204 (özet yok) |
| `listPopular` | `GET /api/archive/popular?city&topic&budget&cursor` | `{ items, nextCursor }` |
| `listAvailableLocals` | `GET /api/locals/available?city` | `LocalSummary[]` |
| `askQuestion` | `POST /api/questions` | `QuestionSummary` (201) |
| `listMyQuestions` | `GET /api/questions/mine` | `QuestionSummary[]` |
| `pageMyQuestions` | `GET /api/questions/mine?limit&cursor&status` | `ListPage<QuestionSummary>` |
| `getMyQuestionStats` | `GET /api/questions/mine/stats` | `{ asked, answered, waiting, cities }` |
| `getQuestionThread` | `GET /api/questions/:id` | `QuestionThread` |
| `rateAnswer` | `POST /api/answers/:id/rating` | `{ rating, localScore }` |
| `likeAnswer` | `POST /api/answers/:id/like` | `AnswerLikes` |
| `getInbox` | `GET /api/inbox` | `InboxView` |
| `submitAnswer` | `POST /api/answers` | `Answer` (201) |
| `declineAssignment` | `POST /api/assignments/:id/decline` | 204 |
| `listMyArchive` | `GET /api/me/archive` | `ArchivedAnswer[]` |
| `pageMyArchive` | `GET /api/me/archive?limit&cursor` | `ListPage<ArchivedAnswer>` |
| `updateAnswer` | `PATCH /api/answers/:id` `AnswerPatch` | `Answer` |
| `getLocalProfile` | `GET /api/locals/:id` | `LocalProfile` |
| `listItineraries` | `GET /api/itineraries?city=…` veya `?localId=…`; isteğe bağlı `limit`, `cursor` | `ListPage<Itinerary>` |
| `createItinerary` | `POST /api/itineraries` `{ title, text }` | `{ id }` (201) |
| `updateItinerary` | `PATCH /api/itineraries/:id` `{ title, text }` | 204 |
| `deleteItinerary` | `DELETE /api/itineraries/:id` | 204 |
| `listNotifications` | `GET /api/notifications?cursor=&limit=` | `{ items: NotificationListItem[], nextCursor: string \| null, unreadCount: number }` |
| `markNotificationsRead` | `POST /api/notifications/read` `{ ids? }` | 204 |
| `updateSettings` | `PATCH /api/me/settings` | `User` |
| `uploadAvatar` | `POST /api/me/avatar` (multipart, alan `file`) | `{ avatarUrl }` (201) |
| `removeAvatar` | `DELETE /api/me/avatar` | 204 |
| `report` | `POST /api/reports` | 204 |
| `listOpenPool` | `GET /api/pool` | `PoolItem[]` |
| `pageOpenPool` | `GET /api/pool?limit&cursor` | `PoolPage` |
| `answerFromPool` | `POST /api/pool/:questionId/answer` `{ text, templateId, archive }` | `Answer` (201) |
| `listBlocked` | `GET /api/me/blocks` | `BlockedUser[]` |
| `pageBlocked` | `GET /api/me/blocks?limit&cursor` | `ListPage<BlockedUser>` |
| `blockUser` | `POST /api/me/blocks` `{ userId }` | 204 |
| `unblockUser` | `DELETE /api/me/blocks/:userId` | 204 |
| (realtime) | `POST /api/realtime/token` | `{ token, expiresAt }` |
| `AuthPort` | `/api/auth/*` (Better Auth) + `GET /api/me/session`, `PATCH /api/me/session` `{ currentCity?, roleOverride? }` | `Session` |
| `DemoControls` | `POST /api/dev/reset`, `POST /api/dev/config` (sadece geliştirmede) | 204 |

**Sayfalama.** `ListPage<T>`, `{ items: T[], nextCursor: string | null }` döner. İlk istek `?limit=20` ile yapılır. Sonraki istekte aynı filtrelerle `nextCursor` gönderilir. `limit` 1–50 aralığındadır. Sorular `status=waiting` veya `status=answered` ile süzülebilir. `PoolPage` ilk sayfada uygun soruların tam sayısını `totalCount` olarak döner. Sonraki sayfalarda bu alan `null` olur. Eski parametresiz istekler dizi dönmeye devam eder. Popüler soruların sayfa boyutu 8'dir.

**Lokal rotaları.** `Itinerary`, `id`, `author` (kimlik, ad, renk ve avatar), `city`, `title`, `text` ve `createdAt` alanlarını içerir. Oturum açanlar, şehre veya yazara göre yayımlanmış rotaları en yeniden en eskiye okuyabilir. Rota, yazıldığı anda lokalin yaşadığı şehirle kaydedilir. Yayımlamak için Lokal modu gerekir. Düzenleme ve silme yalnızca yazara açıktır. Başlık 3–100, serbest metin 10–3000 karakterdir.

**Cevap beğenisi.** Beğenmek için arşivlenmiş cevaba veya özel konuşmaya erişim gerekir. Yazar kendi cevabını beğenemez. Yinelenen beğeniler ve soruyu soranın aynı cevaba verdiği faydalı oy birlikte bir kez sayılır. Her geçerli beğeni 5 XP kazandırır. Lokal Skor soruyu soranın değerlendirmesini kullanır.

**Realtime:** `GET /events?token=…&channels=a,b` → `event: changed` + `data: ChannelEvent`. Ayrıntılar `architecture.md` → "Realtime protokolü" bölümünde.

## `apps/web/src/data/repository.ts`: istemci portu
```ts
export type Unsubscribe = () => void;

export interface Repository {
  // Turist
  findSimilarAnswers(q: { city: CityId; text: string; topic?: Topic }): Promise<SimilarAnswers>;
  summarizeAnswers(input: { question: string; answerIds: Id[] }): Promise<AnswerSummary | null>; // yavaş olabilir
  listPopular(q: { city: CityId; topic?: Topic; budget?: Budget; cursor?: string }): Promise<{ items: ArchivedAnswer[]; nextCursor: string | null }>;
  listAvailableLocals(city: CityId): Promise<LocalSummary[]>; // AskBox avatarları: bugün kapasitesi olan lokaller
  askQuestion(input: AskQuestionInput): Promise<QuestionSummary>;
  listMyQuestions(): Promise<QuestionSummary[]>;
  pageMyQuestions(query?: MyQuestionsQuery): Promise<ListPage<QuestionSummary>>;
  getMyQuestionStats(): Promise<TouristStatsResponse>;
  getQuestionThread(questionId: Id): Promise<QuestionThread>;
  rateAnswer(input: RateAnswerInput): Promise<{ rating: Rating; localScore: number | null }>; // teşekkür ekranı güncel skoru gösterir
  likeAnswer(answerId: Id): Promise<AnswerLikes>;

  // Lokal
  getInbox(): Promise<InboxView>;
  submitAnswer(input: SubmitAnswerInput): Promise<Answer>;
  declineAssignment(assignmentId: Id): Promise<void>; // "Bilmiyorum, sıradakine geçsin" → hemen yeniden atar
  listMyArchive(): Promise<ArchivedAnswer[]>;
  pageMyArchive(query?: ListPageQuery): Promise<ListPage<ArchivedAnswer>>;
  updateAnswer(answerId: Id, patch: AnswerPatch): Promise<Answer>;
  listOpenPool(): Promise<PoolItem[]>;
  pageOpenPool(query?: ListPageQuery): Promise<PoolPage>;
  answerFromPool(input: PoolAnswerInput): Promise<Answer>;

  // Ortak
  getLocalProfile(localId: Id): Promise<LocalProfile>;
  listItineraries(query: ItineraryQuery): Promise<ListPage<Itinerary>>;
  createItinerary(input: ItineraryInput): Promise<{ id: Id }>;
  updateItinerary(id: Id, input: ItineraryInput): Promise<void>;
  deleteItinerary(id: Id): Promise<void>;
  listNotifications(query?: NotificationQuery): Promise<NotificationPage>;
  markNotificationsRead(ids?: Id[]): Promise<void>;
  updateSettings(patch: SettingsPatch): Promise<User>;
  uploadAvatar(file: File): Promise<{ avatarUrl: string }>;
  removeAvatar(): Promise<void>;
  report(input: ReportInput): Promise<void>;
  listBlocked(): Promise<BlockedUser[]>;
  pageBlocked(query?: ListPageQuery): Promise<ListPage<BlockedUser>>;
  blockUser(userId: Id): Promise<void>;
  unblockUser(userId: Id): Promise<void>;

  // Realtime
  subscribe(channel: Channel, cb: (e: ChannelEvent) => void): Unsubscribe;
}

export interface Session {
  user: User;
  currentCity: CityId;
  roleOverride: Role | null;      // oturumdaki rol tercihi
}

export interface AuthPort {
  listDemoUsers(): Promise<User[]>;
  signInAsDemoUser(userId: Id): Promise<Session>;
  getSession(): Promise<Session | null>;
  setCurrentCity(city: CityId): Promise<Session>;
  setRoleOverride(role: Role | null): Promise<Session>;
  signOut(): Promise<void>;
}

export interface DemoControls {     // sadece geliştirme ortamında / mock'ta
  resetDemo(): Promise<void>;
  advanceTime(ms: number): Promise<void>;
  setReassignAfterMinutes(minutes: number): Promise<void>;
  runScheduler(): Promise<void>;  // süresi dolanları hemen işle
}
```

## `packages/contracts/src/errors.ts`
```ts
export type RepoErrorCode =
  | "UNAUTHENTICATED" | "FORBIDDEN" | "NOT_FOUND"
  | "VALIDATION" | "CAPACITY_FULL" | "ASSIGNMENT_EXPIRED" | "ASSIGNMENT_CLOSED" | "ALREADY_RATED"
  | "QUESTION_CLOSED" // açık havuzdaki soruyu başka lokal önce cevapladı
  | "IDEMPOTENCY_KEY_REUSED"; // aynı Idempotency-Key farklı gövdeyle (ADR-038)
  // ASSIGNMENT_CLOSED: cevap/decline gönderilirken atama artık "pending" değil
export class RepoError extends Error {
  constructor(public code: RepoErrorCode, message?: string) { super(message ?? code); }
}
export const HTTP_STATUS: Record<RepoErrorCode, number> = {
  UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, VALIDATION: 400,
  CAPACITY_FULL: 409, ASSIGNMENT_EXPIRED: 409, ASSIGNMENT_CLOSED: 409, ALREADY_RATED: 409, QUESTION_CLOSED: 409, IDEMPOTENCY_KEY_REUSED: 422,
};
// Tekrar güvenliği (ADR-038): yazma isteklerinde `Idempotency-Key: <8-128 karakter, harf/rakam/-/_>` (api.ts →
// IDEMPOTENCY_HEADER, idempotencyKey). İstemci her yeni işlemde UUID üretir, tekrar denemede aynısını yollar.
// Tekrarda cevap aynıdır ve `idempotent-replayed: true` başlığı gelir.
// Hata cevabının gövdesi: { code: RepoErrorCode, message: string }
// HttpAdapter bu gövdeyi tekrar RepoError'a çevirir. Mock ile http aynı hatayı fırlatır.
```

## Domain fonksiyon imzaları (`packages/domain/src/`, taslak)
```ts
// role.ts
resolveRole(user: User, currentCity: CityId, override: Role | null): Role

// matching.ts
interface Candidate { user: User; stats: LocalStats; assignedToday: number; }
filterEligible(q: Question, cands: Candidate[], excludedLocalIds: Id[]): Candidate[]
  // aynı şehir, turistin kendisi değil, bu soruya daha önce atanmamış, assignedToday < dailyLimit
rankCandidates(q: Question, cands: Candidate[], cfg: Config): Candidate[]
  // puan = w.topic*konuUyumu + w.district*semtUyumu + w.speed*hızPuanı; eşitlikte id'ye göre sıralanır (deterministik)
pickNextLocal(q: Question, cands: Candidate[], excluded: Id[], cfg: Config): Candidate | null

// reassignment.ts
isExpired(a: Assignment, now: Timestamp): boolean
planNextStep(q: Question, next: Candidate | null, cfg: Config):
  { action: "reassign"; localId: Id } | { action: "open_pool" }

// Etiketler (UI'ın tek kaynağı)
TOPIC_LABELS: Record<Topic, string>    // "Gizli mekân", "Yerel yemek", "Uygun fiyat", "Rota", "Gece hayatı", "Güvenli yerler"
BUDGET_LABELS: Record<Budget, string>  // "₺", "₺₺", "₺₺₺"

// countdown.ts
remaining(deadline: Timestamp, now: Timestamp): number        // ms, en az 0
isUrgent(deadline: Timestamp, now: Timestamp): boolean        // son 1 dk → nar

// messages.ts  (brief 2.3 + handoff README "Bildirimler")
assigned(localName: string, etaText: string): string
reassigned(prevName: string, newName: string, etaText: string): string
openPool(): string
answered(localName: string): string
localNewQuestion(topic: Topic, district: DistrictId | null, minutes: number): string
localAssignmentExpired(): string
answerRated(touristName: string): string

// stats.ts
computeLocalStats(localId: Id, assignments: Assignment[], answers: Answer[], ratings: Rating[], now: Timestamp, cfg: Config): LocalStats
formatEta(medianMinutes: number | null, cfg: Config): string   // "~25 dk" veya fallback

// similarity.ts
findSimilar(text: string, entries: ArchivedAnswer[], limit: number): ArchivedAnswer[]
  // Türkçe küçük harfe çevirme (toLocaleLowerCase("tr")), stopword temizleme, Jaccard benzerliği
```
