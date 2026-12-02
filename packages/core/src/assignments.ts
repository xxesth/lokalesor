// Atama çekirdeği (ADR-020, ADR-026). api (askQuestion, decline) ve worker (süre dolması, yedek tarama)
// aynı fonksiyonları çağırır. Kurallar @lokale/domain'de; burada transaction, kilit ve yan etkiler var.
//
// Eşzamanlılık:
// - Soru satırı FOR UPDATE ile kilitlenir: aynı soruya iki atama aynı anda yapılamaz.
// - Aday lokal FOR UPDATE SKIP LOCKED ile kilitlenir, günlük sayacı kilit altında koşullu artırılır:
//   iki soru aynı anda aynı lokalin son kapasitesini alamaz; kilitli aday beklenmez, sıradakine geçilir.
// - Atama kapatma FOR UPDATE SKIP LOCKED + "hâlâ pending mi?" kontrolü: aynı süre işi iki kez
//   (BullMQ + yedek tarama, iki worker) çalışsa da tek kez işlenir (idempotent).
import { RepoError, channel, type Assignment, type Id, type LocalStats, type Question } from "@lokale/contracts";
import { assignments, blocks, localStats, questions, users } from "@lokale/db";
import {
  deadlineFor,
  formatEta,
  messages,
  planNextStep,
  rankCandidates,
  filterEligible,
  type Candidate,
} from "@lokale/domain";
import { and, asc, eq, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { canReceiveQuestions } from "./account-profile";
import type { CoreContext } from "./context";
import { newId } from "./ids";
import { localDate } from "./local-day";
import { toAssignment, toQuestion, toUser } from "./mappers";
import { withTx, type Tx } from "./tx";
import { addSystemMessage, notify } from "./writes";

export type AssignResult = { action: "assigned"; assignment: Assignment } | { action: "open_pool" };
export type CloseReason = "expired" | "declined";

/** Engel iki yönlü: turistin engellediği ve turisti engelleyen kişiler. */
export async function blockedWith(tx: Tx, userId: Id): Promise<Id[]> {
  const rows = await tx.db
    .select({ blockerId: blocks.blockerId, blockedId: blocks.blockedId })
    .from(blocks)
    .where(or(eq(blocks.blockerId, userId), eq(blocks.blockedId, userId)));
  return rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId));
}

/** Bir seferde yüklenen aday sayısı. Kilit ya da kapasite yüzünden biterse sonraki sayfa yüklenir. */
export const CANDIDATE_PAGE = 50;

/**
 * Şehirdeki aday lokaller, bir sayfa (yük testi darboğazı, docs/rapor/yuk-testi.md).
 * Eskiden her soruda şehirdeki BÜTÜN lokaller okunuyor, her biri için medyan ve günlük sayı alt sorguyla
 * hesaplanıyordu. Şimdi:
 * - medyan local_stats görünümünden (worker 5 dk'da bir yeniler; yeni lokal → null → hız puanı 0,25),
 * - günlük sayı users.assigned_today sayacından,
 * - kapasitesi dolanlar, soran kişi ve denenmiş/engelli lokaller SQL'de elenir,
 * - SQL domain'in puanını (matchScore) aynı ağırlıklarla hesaplayıp ön sıralar, en iyi CANDIDATE_PAGE kadarını getirir.
 * Kesin sıralama yine domain.rankCandidates'te; SQL ile aynı sırayı verdiğini core testi güvence altına alır.
 */
export async function loadCandidates(tx: Tx, q: Question, excluded: Id[], page = 0): Promise<Candidate[]> {
  const today = localDate(tx.now, tx.tz);
  const used = sql<number>`(case when ${users.assignedDay} = ${today} then ${users.assignedToday} else 0 end)`;
  const median = sql<number | null>`round(${localStats.medianResponseMinutes})`;
  const w = tx.cfg.matchWeights;
  // domain/matching.ts → matchScore ve speedScore ile aynı formül
  const score = sql`(
    ${w.topic} * (case when ${q.topic}::topic = any(${users.interests}) then 1 else 0 end)
    + ${w.district} * (case when ${users.homeDistrict} is not distinct from ${q.district} and ${q.district}::text is not null then 1 else 0 end)
    + ${w.speed} * (case when ${median} is null then 0.25 else greatest(0, 1 - ${median} / 120.0) end)
  )`;
  const rows = await tx.db
    .select({ user: users, assignedToday: used, median })
    .from(users)
    .leftJoin(localStats, eq(localStats.localId, users.id))
    .where(and(
      eq(users.homeCity, q.city),
      canReceiveQuestions(tx.db),
      ne(users.id, q.touristId),
      excluded.length ? notInArray(users.id, excluded) : undefined,
      sql`${used} < ${users.dailyLimit}`,
    ))
    .orderBy(sql`${score} desc`, asc(users.id))
    .limit(CANDIDATE_PAGE)
    .offset(page * CANDIDATE_PAGE);

  return rows.map((r) => {
    // Eşleştirme sadece medyan süreyi kullanır; diğer alanlar burada hesaplanmaz.
    const stats: LocalStats = {
      userId: r.user.id,
      medianResponseMinutes: r.median === null ? null : Number(r.median),
      responseRate: null,
      localScore: null,
      answeredCount: 0,
      ratedCount: 0,
    };
    return { user: toUser(r.user), stats, assignedToday: Number(r.assignedToday) };
  });
}

/**
 * Sıralı adaylardan ilk kilitlenebilen ve kapasitesi hâlâ olanı seçer, günlük sayacını artırır.
 * 1. FOR UPDATE SKIP LOCKED: başka bir transaction'ın tuttuğu aday beklenmez, sıradakine geçilir.
 * 2. Koşullu UPDATE, kilitten SONRA ayrı bir sorgu: READ COMMITTED'da kilidi az önce bırakan transaction'ın
 *    commit ettiği sayacı görür. Kapasite doluysa satır güncellenmez, sıradaki adaya geçilir.
 * Sayaç atamayla aynı transaction'da: geri alınırsa o da geri alınır. (Eski sürümde sayım kilitle aynı sorgudaydı ve
 * birden fazla api kopyasında limit aşılıyordu: k6 yük testi, 2026-12-01; ADR-030 notu.)
 */
async function lockFirstAvailable(tx: Tx, ranked: Candidate[]): Promise<Candidate | null> {
  const today = localDate(tx.now, tx.tz);
  for (const c of ranked) {
    const [locked] = await tx.db.select({ id: users.id }).from(users).where(eq(users.id, c.user.id)).for("update", { skipLocked: true });
    if (!locked) continue;
    const [taken] = await tx.db
      .update(users)
      .set({
        assignedToday: sql`(case when ${users.assignedDay} = ${today} then ${users.assignedToday} + 1 else 1 end)`,
        assignedDay: sql`${today}`,
      })
      .where(and(eq(users.id, c.user.id), sql`(${users.assignedDay} is distinct from ${today} or ${users.assignedToday} < ${users.dailyLimit})`))
      .returning({ id: users.id });
    if (taken) return c;
  }
  return null;
}

/**
 * Soruyu sıradaki uygun lokale atar; deneme sınırı aşıldıysa ya da aday yoksa açık havuza alır.
 * Çağıran aynı transaction içindedir (askQuestion: yeni soru; closeAndReassign: önceki atama kapandı).
 * @param prev önceki lokal (yeniden atamada mesaj metni için), ilk atamada null
 */
export async function assignNext(tx: Tx, questionId: Id, prev: { id: Id; name: string } | null): Promise<AssignResult> {
  const [qRow] = await tx.db.select().from(questions).where(eq(questions.id, questionId)).for("update");
  if (!qRow) throw new RepoError("NOT_FOUND", "Soru bulunamadı.");
  const q = toQuestion(qRow);

  const previous = await tx.db.select({ localId: assignments.localId }).from(assignments).where(eq(assignments.questionId, q.id));
  const excluded = [...new Set([...previous.map((p) => p.localId), ...(await blockedWith(tx, q.touristId))])];

  let next: Candidate | null = null;
  if (q.attemptCount < tx.cfg.maxAttempts) {
    // En iyi adaylar çoğunlukla ilk sayfada; hepsi kilitli ya da dolu çıkarsa sonraki sayfaya geçilir.
    for (let page = 0; !next; page++) {
      const candidates = await loadCandidates(tx, q, excluded, page);
      next = await lockFirstAvailable(tx, rankCandidates(q, filterEligible(q, candidates, excluded), tx.cfg));
      if (candidates.length < CANDIDATE_PAGE) break;
    }
  }
  const step = planNextStep(q, next, tx.cfg);

  if (step.action === "open_pool" || !next) {
    await tx.db
      .update(questions)
      .set({ status: "open_pool", currentAssignmentId: null, pooledAt: new Date(tx.now) })
      .where(eq(questions.id, q.id));
    await addSystemMessage(tx, q.id, "open_pool", messages.openPool());
    tx.publish(channel.pool(q.city));
    return { action: "open_pool" };
  }

  const local = next.user;
  const assignment: Assignment = {
    id: newId(),
    questionId: q.id,
    localId: local.id,
    attempt: q.attemptCount + 1,
    assignedAt: tx.now,
    deadline: deadlineFor(tx.now, tx.cfg),
    status: "pending",
    resolvedAt: null,
  };
  await tx.db.insert(assignments).values({
    ...assignment,
    assignedAt: new Date(assignment.assignedAt),
    deadline: new Date(assignment.deadline),
    resolvedAt: null,
  });
  await tx.db
    .update(questions)
    .set({ status: "assigned", attemptCount: assignment.attempt, currentAssignmentId: assignment.id })
    .where(eq(questions.id, q.id));

  const eta = formatEta(next.stats.medianResponseMinutes);
  if (prev) {
    await addSystemMessage(tx, q.id, "reassigned", messages.reassigned(prev.name, local.name, eta));
    await notify(tx, { userId: q.touristId, kind: "question_reassigned", questionId: q.id, text: messages.notifyQuestionReassigned(local.name), actorId: local.id });
  } else {
    await addSystemMessage(tx, q.id, "assigned", messages.assigned(local.name, eta));
    await notify(tx, { userId: q.touristId, kind: "question_assigned", questionId: q.id, text: messages.notifyQuestionAssigned(local.name), actorId: local.id });
  }
  await notify(tx, {
    userId: local.id,
    kind: "new_question",
    questionId: q.id,
    text: messages.localNewQuestion(q.topic, q.district, tx.cfg.reassignAfterMinutes),
    actorId: null,
  });
  tx.publish(channel.inbox(local.id));
  tx.publish(channel.question(q.id));
  tx.scheduleDeadline({ assignmentId: assignment.id, deadline: assignment.deadline });
  return { action: "assigned", assignment };
}

/** Kilitli, pending bir atamayı kapatıp sıradakine geçer. */
async function closeLocked(tx: Tx, a: Assignment, reason: CloseReason): Promise<AssignResult> {
  await tx.db.update(assignments).set({ status: reason, resolvedAt: new Date(tx.now) }).where(eq(assignments.id, a.id));
  const [prev] = await tx.db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, a.localId));
  tx.publish(channel.inbox(a.localId));
  if (reason === "expired") {
    await notify(tx, { userId: a.localId, kind: "assignment_expired", questionId: a.questionId, text: messages.localAssignmentExpired(), actorId: null });
  }
  return assignNext(tx, a.questionId, prev ?? null);
}

/**
 * Süre dolması (worker) için. Idempotent: atama yoksa, artık pending değilse, başka bir süreç kilitliyse
 * ya da süresi henüz dolmamışsa hiçbir şey yapmaz ve null döner.
 */
export async function closeAndReassign(ctx: CoreContext, assignmentId: Id, reason: CloseReason): Promise<AssignResult | null> {
  return withTx(ctx, async (tx) => {
    const [row] = await tx.db
      .select()
      .from(assignments)
      .where(and(eq(assignments.id, assignmentId), eq(assignments.status, "pending")))
      .for("update", { skipLocked: true });
    if (!row) return null;
    const a = toAssignment(row);
    if (reason === "expired" && a.deadline > tx.now) return null;
    return closeLocked(tx, a, reason);
  });
}

/** "Bilmiyorum, sıradakine geçsin" (api: POST /api/assignments/:id/decline). Aktör oturumdan gelir. */
export async function declineAssignment(ctx: CoreContext, actorId: Id, assignmentId: Id): Promise<void> {
  await withTx(ctx, async (tx) => {
    const [row] = await tx.db.select().from(assignments).where(eq(assignments.id, assignmentId)).for("update");
    if (!row) throw new RepoError("NOT_FOUND", "Atama bulunamadı.");
    const a = toAssignment(row);
    if (a.localId !== actorId) throw new RepoError("FORBIDDEN", "Bu soru sana atanmamış.");
    if (a.status !== "pending") throw new RepoError("ASSIGNMENT_CLOSED", "Bu soru artık sende değil.");
    await closeLocked(tx, a, "declined");
  });
}

/**
 * Yedek tarama (worker, dakikada bir) ve dev "zamanı ileri sar". Kısmi index'i kullanır.
 * Her atama kendi transaction'ında kapanır; birden çok worker güvenle aynı anda çalışabilir.
 * @returns kapatılan atama sayısı
 */
export async function sweepExpired(ctx: CoreContext, limit = 200): Promise<number> {
  const { now } = await ctx.runtime.load();
  const due = await ctx.db
    .select({ id: assignments.id })
    .from(assignments)
    .where(and(eq(assignments.status, "pending"), lte(assignments.deadline, new Date(now))))
    .orderBy(asc(assignments.deadline))
    .limit(limit);
  let closed = 0;
  for (const { id } of due) {
    if (await closeAndReassign(ctx, id, "expired")) closed++;
  }
  return closed;
}
