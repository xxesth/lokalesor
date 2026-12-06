// Repository'nin tarayıcı içi uygulaması. Sunucudaki core use-case'lerinin aynısını
// @lokale/domain fonksiyonlarıyla yapar. Mock hile yapmaz: async, ID/zaman burada üretilir,
// hatalar RepoError olarak fırlatılır (ADR-003).
import {
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  LIST_PAGE_SIZE,
  RepoError,
  answerPatch,
  askQuestionInput,
  blockUserInput,
  channel,
  decodeDateCursor,
  decodeNotificationCursor,
  encodeNotificationCursor,
  encodeDateCursor,
  listPageQuery,
  itineraryInput,
  itineraryQuery,
  myQuestionsQuery,
  notificationQuery,
  poolAnswerInput,
  popularQuery,
  rateAnswerInput,
  reportInput,
  settingsPatch,
  submitAnswerInput,
  type Answer,
  type ArchivedAnswer,
  type Assignment,
  type AssignmentWithLocal,
  type Channel,
  type Id,
  type LocalBadge,
  type ListPageQuery,
  type LocalSummary,
  type Notification,
  type NotificationKind,
  type Question,
  type QuestionSummary,
  type SystemMessage,
  type SystemMessageKind,
  type ThreadItem,
  type User,
} from "@lokale/contracts";
import {
  DEMO_CONFIG,
  MINUTE,
  MOCK_DUPLICATE_SCORE,
  SUMMARY_MAX_SOURCES,
  computeLocalStats,
  computeLocalProgress,
  DEMO_HISTORY_TOURIST_ID,
  LOCAL_BADGE_LABELS,
  computeTouristStats,
  deadlineFor,
  formatEta,
  isExpired,
  isWaiting,
  messages,
  pickNextLocal,
  planNextStep,
  openPoolCity,
  resolveRole,
  scoreSimilar,
  type Candidate,
  type Config,
} from "@lokale/domain";
import type { z } from "zod";
import type { DemoControls, Repository } from "../repository";
import { currentUser, mockAuth } from "./mock-auth";
import { getStore, type MockState } from "./store";

type Touch = (c: Channel) => void;
const store = () => getStore();

// ---------- yardımcılar ----------

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) throw new RepoError("VALIDATION", r.error.issues[0]?.message ?? "Geçersiz girdi.");
  return r.data;
}

function compareIds(a: Id, b: Id): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

function readPopularCursor(cursor: string): [number, Id] {
  const separator = cursor.indexOf(":");
  const count = Number(cursor.slice(0, separator));
  const id = cursor.slice(separator + 1);
  if (separator < 1 || !id || !Number.isSafeInteger(count) || count < 0) {
    throw new RepoError("VALIDATION", "Sayfalama bilgisi geçersiz. Listeyi baştan aç.");
  }
  return [count, id];
}

function pageByDate<T>(items: T[], query: ListPageQuery, key: (item: T) => { createdAt: number; id: Id }, order: "asc" | "desc" = "desc") {
  const { cursor, limit = LIST_PAGE_SIZE } = parse(listPageQuery, query);
  const before = cursor ? decodeDateCursor(cursor) : null;
  if (cursor && !before) throw new RepoError("VALIDATION", "Sayfalama bilgisi geçersiz. Listeyi baştan aç.");
  const direction = order === "asc" ? 1 : -1;
  const compare = (a: ReturnType<typeof key>, b: ReturnType<typeof key>) =>
    direction * (a.createdAt - b.createdAt || compareIds(a.id, b.id));
  const boundary = before ? { createdAt: Date.parse(before[0]), id: before[1] } : null;
  const following = items.filter((item) => !boundary || compare(key(item), boundary) > 0);
  const pageItems = following.sort((a, b) => compare(key(a), key(b))).slice(0, limit);
  const last = pageItems.at(-1);
  const next = following.length > limit && last ? key(last) : null;
  return {
    items: pageItems,
    nextCursor: next ? encodeDateCursor(new Date(next.createdAt).toISOString().replace("Z", "000Z"), next.id) : null,
  };
}

function cfgOf(s: MockState): Config {
  return { ...DEMO_CONFIG, reassignAfterMinutes: s.reassignAfterMinutes };
}

function startOfDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function userById(s: MockState, id: Id): User {
  const u = s.users.find((x) => x.id === id);
  if (!u) throw new RepoError("NOT_FOUND", "Kullanıcı bulunamadı.");
  return u;
}

function statsOf(s: MockState, localId: Id, now: number) {
  return computeLocalStats(localId, s.assignments, s.answers, s.ratings, now, cfgOf(s));
}

function progressOf(s: MockState, localId: Id) {
  const questions = new Map(s.questions.map((question) => [question.id, question]));
  const pooled = new Set(s.messages.filter(({ kind }) => kind === "open_pool").map(({ questionId }) => questionId));
  const answered = new Set<Id>();
  const travelers = new Set<Id>();
  let poolAnswers = 0;
  for (const answer of s.answers) {
    if (answer.localId !== localId) continue;
    const tourist = questions.get(answer.questionId)?.touristId;
    if (!tourist || tourist === localId || tourist === DEMO_HISTORY_TOURIST_ID) continue;
    answered.add(answer.id);
    travelers.add(tourist);
    if (pooled.has(answer.questionId)) poolAnswers++;
  }
  const voters = answerVoters(s);
  const usefulVotes = [...answered].reduce((total, id) => total + (voters.get(id)?.size ?? 0), 0);
  return computeLocalProgress({
    answers: answered.size, usefulVotes, travelers: travelers.size, poolAnswers,
    asked: s.questions.filter((question) => question.touristId === localId).length,
  });
}

function summary(s: MockState, u: User, now: number): LocalSummary {
  return {
    id: u.id,
    name: u.name,
    color: u.color,
    avatarUrl: u.avatarUrl,
    homeCity: u.homeCity,
    homeDistrict: u.homeDistrict,
    verified: u.verified,
    medianResponseMinutes: statsOf(s, u.id, now).medianResponseMinutes,
  };
}

function assignedToday(s: MockState, localId: Id, now: number): number {
  const from = startOfDay(now);
  return s.assignments.filter((a) => a.localId === localId && a.assignedAt >= from && a.assignedAt <= now).length;
}

/** userId'nin engellediği ve onu engelleyen kişiler (engel iki yönlü). */
function blockedWith(s: MockState, userId: Id): Set<Id> {
  const out = new Set<Id>();
  for (const b of s.blocks) {
    if (b.blockerId === userId) out.add(b.blockedId);
    if (b.blockedId === userId) out.add(b.blockerId);
  }
  return out;
}

function pooledAt(s: MockState, q: Question): number {
  const m = s.messages.filter((x) => x.questionId === q.id && x.kind === "open_pool").at(-1);
  return m?.createdAt ?? q.createdAt;
}

function candidates(s: MockState, now: number): Candidate[] {
  return s.users.map((user) => ({ user, stats: statsOf(s, user.id, now), assignedToday: assignedToday(s, user.id, now) }));
}

function addMessage(s: MockState, q: Question, kind: SystemMessageKind, text: string, now: number, touch: Touch) {
  const m: SystemMessage = { id: store().nextId(s, "m"), questionId: q.id, kind, text, createdAt: now };
  s.messages.push(m);
  touch(channel.question(q.id));
}

function notify(
  s: MockState,
  userId: Id,
  kind: NotificationKind,
  q: Question,
  text: string,
  actor: LocalSummary | null,
  now: number,
  touch: Touch,
  id = store().nextId(s, "n"),
) {
  const n: Notification = { id, userId, kind, actor, questionId: q.id, text, read: false, createdAt: now };
  s.notifications.push(n);
  touch(channel.notifications(userId));
}

function notifyEarnedBadges(s: MockState, userId: Id, q: Question, before: LocalBadge[], now: number, touch: Touch) {
  for (const badge of progressOf(s, userId).badges) {
    const id = `badge:${userId}:${badge}`;
    if (!before.includes(badge) && !s.notifications.some((notification) => notification.id === id)) {
      notify(s, userId, "badge_earned", q, messages.badgeEarned(LOCAL_BADGE_LABELS[badge].name), null, now, touch, id);
    }
  }
}

function withLocal(s: MockState, a: Assignment, now: number): AssignmentWithLocal {
  return { ...a, local: summary(s, userById(s, a.localId), now) };
}

function questionSummary(s: MockState, q: Question, now: number): QuestionSummary {
  const cur = q.currentAssignmentId ? s.assignments.find((a) => a.id === q.currentAssignmentId) : undefined;
  return { question: q, currentAssignment: cur && cur.status === "pending" ? withLocal(s, cur, now) : null };
}

function answerVoters(s: MockState) {
  const byAnswer = new Map<Id, Set<Id>>();
  function add(answerId: Id, voterId: Id) {
    const voters = byAnswer.get(answerId) ?? new Set<Id>();
    voters.add(voterId);
    byAnswer.set(answerId, voters);
  }
  for (const rating of s.ratings) if (rating.useful === true) add(rating.answerId, rating.touristId);
  for (const like of s.answerLikes ?? []) add(like.answerId, like.userId);
  return byAnswer;
}

function likeStats(s: MockState, answerId: Id, viewerId: Id, voters: Set<Id> | undefined) {
  return { usefulCount: (voters?.size ?? 0) + (s.usefulBoost[answerId] ?? 0), likedByMe: voters?.has(viewerId) ?? false };
}

function canReadQuestion(s: MockState, q: Question, actorId: Id) {
  return q.touristId === actorId
    || s.assignments.some((a) => a.questionId === q.id && a.localId === actorId)
    || s.answers.some((a) => a.questionId === q.id && a.localId === actorId);
}

function archivedAnswers(s: MockState, now: number, viewerId: Id, filter: (q: Question, a: Answer) => boolean): ArchivedAnswer[] {
  const out: ArchivedAnswer[] = [];
  const voters = answerVoters(s);
  for (const a of s.answers) {
    if (!a.archived) continue;
    const q = s.questions.find((x) => x.id === a.questionId);
    if (!q || !filter(q, a)) continue;
    out.push({
      questionId: q.id,
      questionText: q.text,
      topic: q.topic,
      budget: q.budget,
      district: q.district,
      answer: a,
      local: summary(s, userById(s, a.localId), now),
      ...likeStats(s, a.id, viewerId, voters.get(a.id)),
    });
  }
  return out;
}

// ---------- çekirdek akışlar (Faz 2'de packages/core karşılığı) ----------

/** Sıradaki uygun lokale atar; yoksa açık havuz. assignNext + closeAndReassign'in ortak parçası. */
function assignNext(s: MockState, q: Question, now: number, touch: Touch, prev: User | null) {
  const cfg = cfgOf(s);
  const excluded = [
    ...s.assignments.filter((a) => a.questionId === q.id).map((a) => a.localId),
    ...blockedWith(s, q.touristId),
  ];
  const next = pickNextLocal(q, candidates(s, now), excluded, cfg);
  const step = planNextStep(q, next, cfg);

  if (step.action === "open_pool" || !next) {
    q.status = "open_pool";
    q.currentAssignmentId = null;
    addMessage(s, q, "open_pool", messages.openPool(), now, touch);
    touch(channel.pool(q.city));
    return;
  }

  const local = next.user;
  const a: Assignment = {
    id: store().nextId(s, "a"),
    questionId: q.id,
    localId: local.id,
    attempt: q.attemptCount + 1,
    assignedAt: now,
    deadline: deadlineFor(now, cfg),
    status: "pending",
    resolvedAt: null,
  };
  s.assignments.push(a);
  q.attemptCount = a.attempt;
  q.currentAssignmentId = a.id;
  q.status = "assigned";

  const eta = formatEta(next.stats.medianResponseMinutes);
  const localSum = summary(s, local, now);
  if (prev) {
    addMessage(s, q, "reassigned", messages.reassigned(prev.name, local.name, eta), now, touch);
    notify(s, q.touristId, "question_reassigned", q, messages.notifyQuestionReassigned(local.name), localSum, now, touch);
  } else {
    addMessage(s, q, "assigned", messages.assigned(local.name, eta), now, touch);
    notify(s, q.touristId, "question_assigned", q, messages.notifyQuestionAssigned(local.name), localSum, now, touch);
  }
  notify(s, local.id, "new_question", q, messages.localNewQuestion(q.topic, q.district, cfg.reassignAfterMinutes), null, now, touch);
  touch(channel.inbox(local.id));
}

/** Süre dolması ya da "Bilmiyorum": idempotent (atama artık pending değilse hiçbir şey yapmaz). */
function closeAndReassign(s: MockState, assignmentId: Id, reason: "expired" | "declined", now: number, touch: Touch) {
  const a = s.assignments.find((x) => x.id === assignmentId);
  if (!a || a.status !== "pending") return;
  const q = s.questions.find((x) => x.id === a.questionId);
  if (!q) return;
  a.status = reason;
  a.resolvedAt = now;
  const prev = userById(s, a.localId);
  touch(channel.inbox(prev.id));
  if (reason === "expired") {
    notify(s, prev.id, "assignment_expired", q, messages.localAssignmentExpired(), null, now, touch);
  }
  assignNext(s, q, now, touch, prev);
}

function expireDue(s: MockState, now: number, touch: Touch) {
  for (const a of [...s.assignments]) {
    if (isExpired(a, now)) closeAndReassign(s, a.id, "expired", now, touch);
  }
}

// ---------- Repository ----------

export const mockRepository: Repository = {
  async listItineraries(query) {
    currentUser();
    const filter = parse(itineraryQuery, query);
    const s = store().read();
    const items = (s.itineraries ?? []).filter((item) => filter.city !== undefined
      ? item.city === filter.city : item.authorId === filter.localId);
    const page = pageByDate(items, filter, (item) => item);
    return {
      ...page,
      items: page.items.map(({ authorId, ...item }) => {
        const { id, name, color, avatarUrl } = userById(s, authorId);
        return { ...item, author: { id, name, color, avatarUrl } };
      }),
    };
  },

  async createItinerary(input) {
    const session = await mockAuth.getSession();
    if (!session) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    const { user, currentCity, roleOverride } = session;
    if (resolveRole(user, currentCity, roleOverride) !== "local") {
      throw new RepoError("FORBIDDEN", "Rota paylaşmak için Lokal moduna geç.");
    }
    const data = parse(itineraryInput, input);
    return store().transact((s, now) => {
      const id = store().nextId(s, "route");
      (s.itineraries ??= []).push({ ...data, id, authorId: user.id, city: userById(s, user.id).homeCity, createdAt: now });
      return { id };
    });
  },

  async updateItinerary(id, input) {
    const actor = currentUser();
    const data = parse(itineraryInput, input);
    await store().transact((s) => {
      const item = s.itineraries?.find((itinerary) => itinerary.id === id && itinerary.authorId === actor.id);
      if (!item) throw new RepoError("NOT_FOUND", "Düzenleyebileceğin bir rota bulunamadı.");
      Object.assign(item, data);
    });
  },

  async deleteItinerary(id) {
    const actor = currentUser();
    await store().transact((s) => {
      const index = s.itineraries?.findIndex((itinerary) => itinerary.id === id && itinerary.authorId === actor.id) ?? -1;
      if (index < 0) throw new RepoError("NOT_FOUND", "Silebileceğin bir rota bulunamadı.");
      s.itineraries?.splice(index, 1);
    });
  },
  async findSimilarAnswers(q) {
    const s = store().read();
    const now = store().now();
    const pool = archivedAnswers(s, now, currentUser().id, (qq) => qq.city === q.city);
    // Mock kelime örtüşmesi kullanır; gerçek arka uç anlamsal arama (ADR-039). Puanların ölçeği farklı.
    const scored = scoreSimilar(q.text, pool, (e) => e.questionText, 3).map(({ entry, score }) => ({ ...entry, similarity: score }));
    return { items: scored, duplicate: scored[0] && scored[0].similarity >= MOCK_DUPLICATE_SCORE ? scored[0] : null };
  },

  async summarizeAnswers(input) {
    // Mock'ta dil modeli yok: her cevabın ilk cümlesi, kaynağıyla. Arayüz akışı (liste → özet) böyle denenir.
    const s = store().read();
    const picked = input.answerIds
      .slice(0, SUMMARY_MAX_SOURCES)
      .map((id) => s.answers.find((a) => a.id === id && a.archived))
      .filter((a) => a !== undefined);
    if (!picked.length) return null;
    const sentences = picked.map((a) => ({ text: (a.text.match(/^[^.!?]+[.!?]?/)?.[0] ?? a.text).trim(), sources: [a.id] }));
    const text = sentences.map((x, i) => `${/[.!?]$/.test(x.text) ? x.text : `${x.text}.`} [${i + 1}]`).join(" ");
    return { text, sentences, sources: picked.map((a) => a.id), model: "mock" };
  },

  async listPopular(q) {
    const { city, topic, budget, cursor } = parse(popularQuery, q);
    const before = cursor ? readPopularCursor(cursor) : null;
    const s = store().read();
    const now = store().now();
    const items = archivedAnswers(
      s,
      now,
      currentUser().id,
      (qq) => qq.city === city && (!topic || qq.topic === topic) && (!budget || qq.budget === budget),
    ).filter(({ usefulCount, answer }) => !before || usefulCount < before[0]
      || (usefulCount === before[0] && compareIds(answer.id, before[1]) < 0))
      .sort((a, b) => b.usefulCount - a.usefulCount || compareIds(b.answer.id, a.answer.id));
    const last = items[7];
    return { items: items.slice(0, 8), nextCursor: items.length > 8 && last ? `${last.usefulCount}:${last.answer.id}` : null };
  },

  async listAvailableLocals(city) {
    const me = currentUser();
    const s = store().read();
    const now = store().now();
    const blocked = blockedWith(s, me.id);
    return s.users
      .filter((u) => u.homeCity === city && u.id !== me.id && !blocked.has(u.id) && assignedToday(s, u.id, now) < u.dailyLimit)
      .map((u) => summary(s, u, now))
      .filter((l) => l.medianResponseMinutes !== null)
      .sort((a, b) => (a.medianResponseMinutes ?? 999) - (b.medianResponseMinutes ?? 999))
      .slice(0, 5);
  },

  async askQuestion(input) {
    const me = currentUser();
    const data = parse(askQuestionInput, input);
    return store().transact((s, now, touch) => {
      const before = progressOf(s, me.id).badges;
      const q: Question = {
        id: store().nextId(s, "q"),
        touristId: me.id,
        city: data.city,
        district: data.district,
        text: data.text,
        topic: data.topic,
        budget: data.budget,
        status: "pending",
        attemptCount: 0,
        currentAssignmentId: null,
        createdAt: now,
      };
      s.questions.push(q);
      notifyEarnedBadges(s, me.id, q, before, now, touch);
      assignNext(s, q, now, touch, null);
      touch(channel.notifications(me.id));
      return questionSummary(s, q, now);
    });
  },

  async listMyQuestions() {
    const me = currentUser();
    const s = store().read();
    const now = store().now();
    return s.questions
      .filter((q) => q.touristId === me.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((q) => questionSummary(s, q, now));
  },

  async pageMyQuestions(query = {}) {
    const { status, ...page } = parse(myQuestionsQuery, query);
    const me = currentUser();
    const s = store().read();
    const questions = s.questions.filter((q) => q.touristId === me.id && (!status || isWaiting(q.status) === (status === "waiting")));
    const result = pageByDate(questions, page, (question) => question);
    const now = store().now();
    return { ...result, items: result.items.map((q) => questionSummary(s, q, now)) };
  },

  async getMyQuestionStats() {
    const me = currentUser();
    return computeTouristStats(store().read().questions.filter((q) => q.touristId === me.id));
  },

  async getQuestionThread(questionId) {
    const me = currentUser();
    const s = store().read();
    const now = store().now();
    const q = s.questions.find((x) => x.id === questionId);
    if (!q) throw new RepoError("NOT_FOUND", "Soru bulunamadı.");
    const asker = userById(s, q.touristId);
    if (!canReadQuestion(s, q, me.id)) throw new RepoError("FORBIDDEN", "Bu soruyu göremezsin.");

    const voters = answerVoters(s);
    const items: ThreadItem[] = [
      ...s.messages.filter((m) => m.questionId === q.id).map((message) => ({ type: "system" as const, message })),
      ...s.answers
        .filter((a) => a.questionId === q.id)
        .map((answer) => ({
          type: "answer" as const, answer, local: summary(s, userById(s, answer.localId), now),
          ...likeStats(s, answer.id, me.id, voters.get(answer.id)),
        })),
    ].sort((a, b) => at(a) - at(b));

    const assignments = s.assignments
      .filter((a) => a.questionId === q.id)
      .sort((a, b) => a.attempt - b.attempt)
      .map((a) => withLocal(s, a, now));
    const answerIds = new Set(s.answers.filter((a) => a.questionId === q.id).map((a) => a.id));

    return {
      question: q,
      asker: { name: asker.name, color: asker.color },
      items,
      assignments,
      currentAssignment: assignments.find((a) => a.id === q.currentAssignmentId && a.status === "pending") ?? null,
      myRating: s.ratings.find((r) => answerIds.has(r.answerId) && r.touristId === me.id) ?? null,
    };
  },

  async rateAnswer(input) {
    const me = currentUser();
    const data = parse(rateAnswerInput, input);
    return store().transact((s, now, touch) => {
      const answer = s.answers.find((a) => a.id === data.answerId);
      if (!answer) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
      const q = s.questions.find((x) => x.id === answer.questionId)!;
      if (q.touristId !== me.id) throw new RepoError("FORBIDDEN", "Sadece soruyu soran değerlendirebilir.");
      if (s.ratings.some((r) => r.answerId === answer.id && r.touristId === me.id)) {
        throw new RepoError("ALREADY_RATED", "Bu cevabı zaten değerlendirdin.");
      }
      const rating = {
        id: store().nextId(s, "r"),
        answerId: answer.id,
        touristId: me.id,
        useful: data.useful,
        upToDate: data.upToDate,
        trustworthy: data.trustworthy,
        createdAt: now,
      };
      const before = data.useful === true ? progressOf(s, answer.localId).badges : undefined;
      s.ratings.push(rating);
      touch(channel.question(q.id));
      if (before) {
        notifyEarnedBadges(s, answer.localId, q, before, now, touch);
        notify(s, answer.localId, "answer_rated", q, messages.answerRated(me.name), summary(s, me, now), now, touch);
      }
      return { rating, localScore: statsOf(s, answer.localId, now).localScore };
    });
  },

  async getInbox() {
    const me = currentUser();
    const s = store().read();
    const now = store().now();
    const from = startOfDay(now);
    const pending = s.assignments
      .filter((a) => a.localId === me.id && a.status === "pending" && a.deadline > now)
      .sort((a, b) => a.deadline - b.deadline)
      .map((assignment) => {
        const question = s.questions.find((q) => q.id === assignment.questionId)!;
        const tourist = userById(s, question.touristId);
        return { assignment, question, touristName: tourist.name, touristColor: tourist.color };
      });
    const answeredToday = s.answers
      .filter((a) => a.localId === me.id && a.createdAt >= from)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((answer) => {
        const question = s.questions.find((q) => q.id === answer.questionId)!;
        const asg = s.assignments.find((x) => x.questionId === question.id && x.localId === me.id && x.status === "answered");
        return {
          question,
          answer,
          touristName: userById(s, question.touristId).name,
          responseMinutes: asg ? Math.max(1, Math.round((answer.createdAt - asg.assignedAt) / MINUTE)) : 0,
        };
      });
    return { pending, answeredToday, capacity: { used: assignedToday(s, me.id, now), limit: me.dailyLimit } };
  },

  async likeAnswer(answerId) {
    const me = currentUser();
    return store().transact((s, now, touch) => {
      const answer = s.answers.find((a) => a.id === answerId);
      const question = s.questions.find((q) => q.id === answer?.questionId);
      if (!answer || !question) throw new RepoError("NOT_FOUND", "Cevap bulunamadı.");
      if (!answer.archived && !canReadQuestion(s, question, me.id)) throw new RepoError("FORBIDDEN", "Bu cevabı göremezsin.");
      if (answer.localId === me.id) throw new RepoError("FORBIDDEN", "Kendi cevabını beğenemezsin.");
      const voters = answerVoters(s).get(answerId) ?? new Set<Id>();
      if (!voters.has(me.id)) {
        const before = progressOf(s, answer.localId).badges;
        (s.answerLikes ??= []).push({ answerId, userId: me.id });
        voters.add(me.id);
        notifyEarnedBadges(s, answer.localId, question, before, now, touch);
        touch(channel.question(question.id));
        touch(channel.inbox(answer.localId));
      }
      return likeStats(s, answerId, me.id, voters);
    });
  },

  async submitAnswer(input) {
    const me = currentUser();
    const data = parse(submitAnswerInput, input);
    return store().transact((s, now, touch) => {
      const a = s.assignments.find((x) => x.id === data.assignmentId);
      if (!a) throw new RepoError("NOT_FOUND", "Atama bulunamadı.");
      if (a.localId !== me.id) throw new RepoError("FORBIDDEN", "Bu soru sana atanmamış.");
      if (a.status !== "pending") throw new RepoError("ASSIGNMENT_CLOSED", "Bu soru artık sende değil.");
      if (a.deadline <= now) throw new RepoError("ASSIGNMENT_EXPIRED", "Süre doldu, soru sıradaki lokale geçti.");
      const q = s.questions.find((x) => x.id === a.questionId)!;
      const answer: Answer = {
        id: store().nextId(s, "ans"),
        questionId: q.id,
        localId: me.id,
        text: data.text,
        templateId: data.templateId,
        archived: data.archive,
        createdAt: now,
        editedAt: null,
      };
      const before = progressOf(s, me.id).badges;
      s.answers.push(answer);
      notifyEarnedBadges(s, me.id, q, before, now, touch);
      a.status = "answered";
      a.resolvedAt = now;
      q.status = "answered";
      addMessage(s, q, "answered", messages.answered(me.name), now, touch);
      notify(s, q.touristId, "answer_received", q, messages.notifyAnswerReceived(me.name), summary(s, me, now), now, touch);
      touch(channel.inbox(me.id));
      return answer;
    });
  },

  async declineAssignment(assignmentId) {
    const me = currentUser();
    await store().transact((s, now, touch) => {
      const a = s.assignments.find((x) => x.id === assignmentId);
      if (!a) throw new RepoError("NOT_FOUND", "Atama bulunamadı.");
      if (a.localId !== me.id) throw new RepoError("FORBIDDEN", "Bu soru sana atanmamış.");
      if (a.status !== "pending") throw new RepoError("ASSIGNMENT_CLOSED", "Bu soru artık sende değil.");
      closeAndReassign(s, a.id, "declined", now, touch);
    });
  },

  async listMyArchive() {
    const me = currentUser();
    const s = store().read();
    const now = store().now();
    const voters = answerVoters(s);
    return s.answers
      .filter((a) => a.localId === me.id && a.text !== "(geçmiş cevap)")
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((a) => {
        const q = s.questions.find((x) => x.id === a.questionId)!;
        return {
          questionId: q.id,
          questionText: q.text,
          topic: q.topic,
          budget: q.budget,
          district: q.district,
          answer: a,
          local: summary(s, me, now),
          ...likeStats(s, a.id, me.id, voters.get(a.id)),
        };
      });
  },

  async updateAnswer(answerId, patch) {
    const me = currentUser();
    const data = parse(answerPatch, patch);
    return store().transact((s, now, touch) => {
      const a = s.answers.find((x) => x.id === answerId);
      if (!a) throw new RepoError("NOT_FOUND");
      if (a.localId !== me.id) throw new RepoError("FORBIDDEN");
      if (data.archived !== undefined) a.archived = data.archived;
      if (data.text !== undefined && data.text !== a.text) {
        a.text = data.text;
        a.editedAt = now;
      }
      touch(channel.question(a.questionId));
      return { ...a };
    });
  },

  async pageMyArchive(query = {}) {
    return pageByDate(await mockRepository.listMyArchive(), query, ({ answer }) => answer);
  },

  async listOpenPool() {
    const session = await mockAuth.getSession();
    if (!session) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    const me = session.user;
    const city = openPoolCity(session);
    const s = store().read();
    const blocked = blockedWith(s, me.id);
    return s.questions
      .filter((q) => q.status === "open_pool" && q.city === city && q.touristId !== me.id && !blocked.has(q.touristId))
      .flatMap((q) => {
        const tourist = s.users.find((u) => u.id === q.touristId);
        // Sentetik geçmiş sorularının gösterilecek bir turisti yok.
        return tourist ? [{ question: q, touristName: tourist.name, touristColor: tourist.color, pooledAt: pooledAt(s, q) }] : [];
      })
      .sort((a, b) => a.pooledAt - b.pooledAt);
  },

  async answerFromPool(input) {
    const session = await mockAuth.getSession();
    if (!session) throw new RepoError("UNAUTHENTICATED", "Önce giriş yap.");
    const me = session.user;
    const city = openPoolCity(session);
    const data = parse(poolAnswerInput, input);
    return store().transact((s, now, touch) => {
      const q = s.questions.find((x) => x.id === data.questionId);
      if (!q) throw new RepoError("NOT_FOUND", "Soru bulunamadı.");
      if (q.status !== "open_pool") throw new RepoError("QUESTION_CLOSED", "Bu soruyu başka bir lokal cevapladı.");
      if (q.touristId === me.id) throw new RepoError("FORBIDDEN", "Kendi sorunu cevaplayamazsın.");
      if (q.city !== city || blockedWith(s, me.id).has(q.touristId)) {
        throw new RepoError("FORBIDDEN", "Bu soruyu cevaplayamazsın.");
      }
      // Gönüllü cevap: atama oluşturulmaz, bu yüzden medyan süreyi, yanıt oranını ve kapasiteyi etkilemez (ADR-027).
      const answer: Answer = {
        id: store().nextId(s, "ans"),
        questionId: q.id,
        localId: me.id,
        text: data.text,
        templateId: data.templateId,
        archived: data.archive,
        createdAt: now,
        editedAt: null,
      };
      const before = progressOf(s, me.id).badges;
      s.answers.push(answer);
      notifyEarnedBadges(s, me.id, q, before, now, touch);
      q.status = "answered";
      addMessage(s, q, "answered", messages.answered(me.name), now, touch);
      notify(s, q.touristId, "answer_received", q, messages.notifyAnswerReceived(me.name), summary(s, me, now), now, touch);
      touch(channel.pool(q.city));
      touch(channel.inbox(me.id));
      return answer;
    });
  },

  async pageOpenPool(query = {}) {
    const items = await mockRepository.listOpenPool();
    const page = pageByDate(items, query, ({ pooledAt, question }) => ({ createdAt: pooledAt, id: question.id }), "asc");
    return { ...page, totalCount: query.cursor ? null : items.length };
  },

  async getLocalProfile(localId) {
    const s = store().read();
    const now = store().now();
    const u = userById(s, localId);
    return {
      ...summary(s, u, now),
      stats: statsOf(s, u.id, now),
      progress: progressOf(s, u.id),
      topics: u.interests,
      recentAnswers: archivedAnswers(s, now, currentUser().id, (_q, a) => a.localId === u.id)
        .sort((a, b) => b.answer.createdAt - a.answer.createdAt)
        .slice(0, 3),
    };
  },

  async listNotifications(query = {}) {
    const me = currentUser();
    const { cursor, limit } = parse(notificationQuery, query);
    const before = cursor ? decodeNotificationCursor(cursor) : null;
    if (cursor && !before) throw new RepoError("VALIDATION", "Bildirim sayfası işareti geçersiz.");

    const state = store().read();
    const own = state.notifications.filter((n) => n.userId === me.id);
    const ordered = own.sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id));
    const time = before ? Date.parse(before[0]) : null;
    const rows = before && time !== null
      ? ordered.filter((n) => n.createdAt < time || (n.createdAt === time && n.id.localeCompare(before[1]) < 0))
      : ordered;
    const questions = new Map(state.questions.map(({ id, text }) => [id, text]));
    const last = rows[limit - 1];
    return {
      items: rows.slice(0, limit).map((n) => ({ ...n, questionText: questions.get(n.questionId) ?? null })),
      nextCursor: rows.length > limit && last
        ? encodeNotificationCursor(new Date(last.createdAt).toISOString().replace(/Z$/, "000Z"), last.id)
        : null,
      unreadCount: own.filter((n) => !n.read).length,
    };
  },

  async markNotificationsRead(ids) {
    const me = currentUser();
    await store().transact((s, _now, touch) => {
      for (const n of s.notifications) {
        if (n.userId === me.id && (!ids || ids.includes(n.id))) n.read = true;
      }
      touch(channel.notifications(me.id));
    });
  },

  async updateSettings(patch) {
    const me = currentUser();
    const data = parse(settingsPatch, patch);
    return store().transact((s, _now, touch) => {
      const u = userById(s, me.id);
      if (data.dailyLimit !== undefined) u.dailyLimit = data.dailyLimit;
      if (data.homeDistrict !== undefined) u.homeDistrict = data.homeDistrict;
      if (data.interests !== undefined) u.interests = data.interests;
      if (data.name !== undefined) u.name = data.name;
      if (data.color !== undefined) u.color = data.color;
      touch(channel.inbox(me.id));
      return { ...u };
    });
  },

  async uploadAvatar(file) {
    const me = currentUser();
    if (!(AVATAR_MIME_TYPES as readonly string[]).includes(file.type)) {
      throw new RepoError("VALIDATION", "Sadece JPEG, PNG ya da WebP yükleyebilirsin.");
    }
    if (file.size > AVATAR_MAX_BYTES) throw new RepoError("VALIDATION", "Fotoğraf en çok 1 MB olabilir.");
    // Mock'ta data URL yeter; sunucu EXIF'i siler ve nesne deposuna yazar (ADR-034).
    const avatarUrl = await readAsDataUrl(file);
    await store().transact((s, _now, touch) => {
      userById(s, me.id).avatarUrl = avatarUrl;
      touch(channel.inbox(me.id));
    });
    return { avatarUrl };
  },

  async removeAvatar() {
    const me = currentUser();
    await store().transact((s, _now, touch) => {
      userById(s, me.id).avatarUrl = null;
      touch(channel.inbox(me.id));
    });
  },

  async report(input) {
    const me = currentUser();
    const data = parse(reportInput, input);
    await store().transact((s, now) => {
      s.reports.push({ id: store().nextId(s, "rep"), reporterId: me.id, ...data, status: "open", createdAt: now });
    });
  },

  async listBlocked() {
    const me = currentUser();
    const s = store().read();
    return s.blocks
      .filter((b) => b.blockerId === me.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((b) => {
        const u = userById(s, b.blockedId);
        return { user: { id: u.id, name: u.name, color: u.color, avatarUrl: u.avatarUrl }, blockedAt: b.createdAt };
      });
  },

  async pageBlocked(query = {}) {
    return pageByDate(await mockRepository.listBlocked(), query, ({ blockedAt, user }) => ({ createdAt: blockedAt, id: user.id }));
  },

  async blockUser(userId) {
    const me = currentUser();
    const data = parse(blockUserInput, { userId });
    await store().transact((s, now, touch) => {
      if (data.userId === me.id) throw new RepoError("VALIDATION", "Kendini engelleyemezsin.");
      userById(s, data.userId);
      if (s.blocks.some((b) => b.blockerId === me.id && b.blockedId === data.userId)) return; // idempotent
      s.blocks.push({ blockerId: me.id, blockedId: data.userId, createdAt: now });
      touch(channel.pool(me.homeCity));
    });
  },

  async unblockUser(userId) {
    const me = currentUser();
    await store().transact((s, _now, touch) => {
      s.blocks = s.blocks.filter((b) => !(b.blockerId === me.id && b.blockedId === userId));
      touch(channel.pool(me.homeCity));
    });
  },

  subscribe(ch, cb) {
    return store().subscribe(ch, cb);
  },
};

function at(i: ThreadItem): number {
  return i.type === "system" ? i.message.createdAt : i.answer.createdAt;
}

// ---------- Demo kontrolleri ----------

export const mockDemoControls: DemoControls = {
  async resetDemo() {
    await store().reset();
  },
  async advanceTime(ms) {
    await store().transact((s, _now, touch) => {
      s.offsetMs += ms;
      expireDue(s, Date.now() + s.offsetMs, touch);
    });
  },
  async setReassignAfterMinutes(minutes) {
    await store().transact((s) => {
      s.reassignAfterMinutes = Math.max(1, Math.round(minutes));
    });
  },
  async runScheduler() {
    await runExpireDue();
  },
  async getDebugState() {
    const s = store().read();
    const now = store().now();
    return {
      now,
      offsetMs: s.offsetMs,
      reassignAfterMinutes: s.reassignAfterMinutes,
      assignments: s.assignments
        .filter((a) => a.assignedAt >= startOfDay(now) || a.status === "pending")
        .sort((a, b) => b.assignedAt - a.assignedAt)
        .slice(0, 20)
        .map((a) => ({
          id: a.id,
          questionText: s.questions.find((q) => q.id === a.questionId)?.text ?? "",
          localName: userById(s, a.localId).name,
          attempt: a.attempt,
          status: a.status,
          deadline: a.deadline,
        })),
    };
  },
};

/** Zamanlayıcının çağırdığı iş (worker'daki sweep-expired karşılığı). Sadece yazma gerekiyorsa kilit alır. */
export async function runExpireDue(): Promise<void> {
  const s = store().read();
  const now = store().now();
  if (!s.assignments.some((a) => isExpired(a, now))) return;
  await store().transact((st, n, touch) => expireDue(st, n, touch));
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new RepoError("VALIDATION", "Dosya okunamadı."));
    r.readAsDataURL(file);
  });
}
