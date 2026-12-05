// SÖZLEŞME: istemcinin veri portu. Sadece Mali'nin onayıyla değişir (CLAUDE.md #5).
// Mock (Faz 1) ve Http (Faz 2) adapter'ları bu arayüzü uygular. Aktör her zaman oturumdan alınır.
import type {
  Answer,
  AnswerLikes,
  AnswerPatch,
  AnswerSummary,
  ArchivedAnswer,
  AskQuestionInput,
  BlockedUser,
  Channel,
  ChannelEvent,
  CityId,
  Id,
  InboxView,
  Itinerary,
  ItineraryInput,
  ItineraryQuery,
  ListPage,
  ListPageQuery,
  LocalProfile,
  LocalSummary,
  MyQuestionsQuery,
  NotificationPage,
  NotificationQuery,
  PoolAnswerInput,
  PoolItem,
  PoolPage,
  PopularQuery,
  QuestionSummary,
  QuestionThread,
  RateAnswerInput,
  Rating,
  ReportInput,
  Role,
  Session,
  SettingsPatch,
  SimilarAnswers,
  SimilarQuery,
  SummaryInput,
  SubmitAnswerInput,
  TouristStatsResponse,
  User,
} from "@lokale/contracts";

export type Unsubscribe = () => void;

export interface Repository {
  // Turist
  /** soru yazılırken: benzer cevaplar + "bu soru daha önce soruldu" (ADR-039) */
  findSimilarAnswers(q: SimilarQuery): Promise<SimilarAnswers>;
  /** listedeki cevapların otomatik özeti; yavaş olabilir (yerel model), yoksa null */
  summarizeAnswers(input: SummaryInput): Promise<AnswerSummary | null>;
  listPopular(q: PopularQuery): Promise<{ items: ArchivedAnswer[]; nextCursor: string | null }>;
  /** AskBox avatarları: bugün kapasitesi olan lokaller */
  listAvailableLocals(city: CityId): Promise<LocalSummary[]>;
  askQuestion(input: AskQuestionInput): Promise<QuestionSummary>;
  listMyQuestions(): Promise<QuestionSummary[]>;
  pageMyQuestions(query?: MyQuestionsQuery): Promise<ListPage<QuestionSummary>>;
  getMyQuestionStats(): Promise<TouristStatsResponse>;
  getQuestionThread(questionId: Id): Promise<QuestionThread>;
  /** teşekkür ekranı güncel skoru gösterir */
  rateAnswer(input: RateAnswerInput): Promise<{ rating: Rating; localScore: number | null }>;
  likeAnswer(answerId: Id): Promise<AnswerLikes>;

  // Lokal
  getInbox(): Promise<InboxView>;
  submitAnswer(input: SubmitAnswerInput): Promise<Answer>;
  /** "Bilmiyorum, sıradakine geçsin" → hemen yeniden atar */
  declineAssignment(assignmentId: Id): Promise<void>;
  listMyArchive(): Promise<ArchivedAnswer[]>;
  pageMyArchive(query?: ListPageQuery): Promise<ListPage<ArchivedAnswer>>;
  /** arşive ekle/kaldır ve/veya metni düzenle; sadece cevabı yazan lokal */
  updateAnswer(answerId: Id, patch: AnswerPatch): Promise<Answer>;
  /** Şehrimin açık havuzu (deneme sınırı aşılmış sorular), eskiden yeniye. Engellediğim/beni engelleyen kişilerin soruları gelmez. */
  listOpenPool(): Promise<PoolItem[]>;
  pageOpenPool(query?: ListPageQuery): Promise<PoolPage>;
  /** Havuzdaki soruyu doğrudan cevapla: ilk cevap kazanır, geç kalan QUESTION_CLOSED alır. */
  answerFromPool(input: PoolAnswerInput): Promise<Answer>;

  // Ortak
  getLocalProfile(localId: Id): Promise<LocalProfile>;
  listItineraries(query: ItineraryQuery): Promise<ListPage<Itinerary>>;
  createItinerary(input: ItineraryInput): Promise<{ id: Id }>;
  updateItinerary(id: Id, input: ItineraryInput): Promise<void>;
  deleteItinerary(id: Id): Promise<void>;
  listNotifications(query?: NotificationQuery): Promise<NotificationPage>;
  markNotificationsRead(ids?: Id[]): Promise<void>;
  /** ad, kişi rengi, günlük limit, semt, konular */
  updateSettings(patch: SettingsPatch): Promise<User>;
  /** jpeg/png/webp, en çok AVATAR_MAX_BYTES; aşınca VALIDATION */
  uploadAvatar(file: File): Promise<{ avatarUrl: string }>;
  /** fotoğraf yoksa baş harfli avatar gösterilir */
  removeAvatar(): Promise<void>;
  report(input: ReportInput): Promise<void>;
  /** Engel iki yönlüdür: eşleştirme ve havuzda birbirinize düşmezsiniz. */
  listBlocked(): Promise<BlockedUser[]>;
  pageBlocked(query?: ListPageQuery): Promise<ListPage<BlockedUser>>;
  blockUser(userId: Id): Promise<void>;
  unblockUser(userId: Id): Promise<void>;

  // Realtime
  subscribe(channel: Channel, cb: (e: ChannelEvent) => void): Unsubscribe;
}

export interface AuthPort {
  listDemoUsers(): Promise<User[]>;
  signInAsDemoUser(userId: Id): Promise<Session>;
  getSession(): Promise<Session | null>;
  setCurrentCity(city: CityId): Promise<Session>;
  setRoleOverride(role: Role | null): Promise<Session>;
  signOut(): Promise<void>;
}

/** Sadece geliştirme ortamında / mock'ta. */
export interface DemoControls {
  resetDemo(): Promise<void>;
  advanceTime(ms: number): Promise<void>;
  setReassignAfterMinutes(minutes: number): Promise<void>;
  /** süresi dolanları hemen işle */
  runScheduler(): Promise<void>;
  getDebugState(): Promise<DemoDebugState>;
}

export interface DemoDebugState {
  now: number;
  offsetMs: number;
  reassignAfterMinutes: number;
  assignments: { id: Id; questionText: string; localName: string; attempt: number; status: string; deadline: number }[];
}

/** Sunucu saatine göre "şimdi" (mock'ta ileri sarılabilir). */
export interface Clock {
  now(): number;
}
