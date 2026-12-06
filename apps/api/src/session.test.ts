import { createHmac } from "node:crypto";
import { AVATAR_MAX_BYTES, IDEMPOTENCY_HEADER, IDEMPOTENCY_REPLAYED_HEADER, REALTIME_TOKEN_TTL_MS, type Answer, type ArchivedAnswer, type InboxView, type ListPage, type LocalProfile, type LocalSummary, type NotificationPage, type PoolItem, type PoolPage, type QuestionSummary, type QuestionThread, type RealtimeTokenResponse, type SimilarAnswers } from "@lokale/contracts";
import { newId, seedDemoUsers } from "@lokale/core";
import { answers, assignments, blocks, createDb, itineraries, notifications, questions, ratings, reports, runMigrations, users } from "@lokale/db";
import { and, eq, inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildServer } from "@/server";

const testUrl = process.env.AUTH_TEST_DATABASE_URL;
const baseURL = "http://127.0.0.1:4000";
const secret = "test-only-3b987e63241fa753c1486d22ff2c2940";
const realtimeTokenSecret = "test-realtime-signing-secret-32-characters";

describe.skipIf(!testUrl)("Authenticated API with PostgreSQL", () => {
  const { db, pool } = createDb(testUrl!);
  const avatarObjects = new Map<string, Uint8Array>();
  const app = buildServer({
    logger: false,
    auth: { db, baseURL, secret, demo: true, production: false },
    core: { reassignAfterMinutes: 10 },
    realtimeTokenSecret,
    avatarStorage: {
      async put(userId, image) {
        const url = `https://avatars.test/avatars/${userId}/${newId()}.webp`;
        avatarObjects.set(url, image);
        return url;
      },
      async remove(_userId, url) {
        avatarObjects.delete(url);
      },
    },
  });

  async function signin(userId: string) {
    const response = await app.inject({ method: "POST", url: "/api/auth/demo/sign-in", payload: { userId } });
    expect(response.statusCode).toBe(200);
    const token = response.cookies.find(({ name }) => name.endsWith(".session_token"));
    if (!token) throw new Error("Expected a session cookie.");
    return { cookie: `${token.name}=${encodeURIComponent(token.value)}`, origin: baseURL };
  }

  it("registers two users, verifies email, answers a question and resets a password", async () => {
    const url = "https://lokale.example";
    const suffix = newId();
    const touristEmail = `tourist-${suffix}@test.invalid`;
    const localEmail = `local-${suffix}@test.invalid`;
    const password = "Ab3!xY9z";
    const nextPassword = "New8!Pwd";
    const sent: { to: string; text: string }[] = [];
    const productionApp = buildServer({ logger: false, auth: {
      db, baseURL: url, secret, demo: true, production: true,
      sendAccountEmail: async (message) => { sent.push(message); },
    } });
    const post = (path: string, payload: object, cookie?: string, ip = "192.0.2.10") => productionApp.inject({
      method: "POST", url: path, payload, headers: { origin: url, ...(cookie ? { cookie } : {}), "x-forwarded-for": ip },
    });
    const emailToken = (address: string, mode: string) => {
      const message = sent.findLast((item) => item.to === address && item.text.includes(`islem=${mode}`));
      const link = message?.text.split("\n")[1];
      expect(link).toBeTruthy();
      const parsed = new URL(link!);
      expect(parsed.origin).toBe(url);
      expect(parsed.searchParams.has("token")).toBe(false);
      return new URLSearchParams(parsed.hash.slice(1)).get("token")!;
    };
    const cookieFrom = (response: Awaited<ReturnType<typeof post>>) => {
      const token = response.cookies.find(({ name }) => name.endsWith(".session_token"));
      expect(token?.secure).toBe(true);
      expect(token?.httpOnly).toBe(true);
      return `${token!.name}=${encodeURIComponent(token!.value)}`;
    };
    const registration = { name: "Test User", password, homeCity: "istanbul", interests: ["local_food"], dailyLimit: 4 };
    let questionId: string | undefined;
    try {
      expect((await post("/api/auth/sign-up/email", { ...registration, email: touristEmail, password: password.slice(1) })).statusCode).toBe(400);
      const tourist = await post("/api/auth/sign-up/email", { ...registration, email: touristEmail });
      expect(tourist.statusCode, tourist.body).toBe(204);
      const local = await post("/api/auth/sign-up/email", {
        ...registration, email: localEmail, name: "Test Local", homeCity: "paris", homeDistrict: "montmartre",
      });
      expect(local.statusCode, local.body).toBe(204);
      expect(local.body).toBe("");
      expect(local.cookies).toHaveLength(0);
      const [localProfile] = await db.select({ id: users.id, emailVerified: users.emailVerified }).from(users).where(eq(users.email, localEmail));
      expect(localProfile?.emailVerified).toBe(false);
      const unverified = await post("/api/auth/sign-in/email", { email: localEmail, password });
      expect(unverified.statusCode).toBe(403);

      const verify = (email: string) => post("/api/auth/verify-email", { token: emailToken(email, "dogrula") });
      const verifiedTourist = await verify(touristEmail);
      expect(verifiedTourist.statusCode, verifiedTourist.body).toBe(204);
      const touristLogin = await post("/api/auth/sign-in/email", { email: touristEmail, password });
      expect(touristLogin.statusCode, touristLogin.body).toBe(204);
      const touristCookie = cookieFrom(touristLogin);
      const hiddenProfile = await productionApp.inject({ url: `/api/locals/${localProfile?.id}`, headers: { cookie: touristCookie } });
      expect(hiddenProfile.statusCode).toBe(404);
      const verifiedLocal = await verify(localEmail);
      expect(verifiedLocal.statusCode, verifiedLocal.body).toBe(204);
      const localLogin = await post("/api/auth/sign-in/email", { email: localEmail, password });
      expect(localLogin.statusCode, localLogin.body).toBe(204);
      const localCookie = cookieFrom(localLogin);
      const session = async (cookie: string) => (await productionApp.inject({ url: "/api/me/session", headers: { cookie } })).json();
      expect((await session(localCookie)).user).toMatchObject({
        name: "Test Local", homeCity: "paris", homeDistrict: "montmartre", interests: ["local_food"], dailyLimit: 4, verified: false,
      });
      expect((await session(localCookie)).user).not.toHaveProperty("email");
      const question = await post("/api/questions", {
        text: "Where is an affordable dinner near Montmartre?", city: "paris", district: "montmartre", topic: "local_food", budget: "low",
      }, touristCookie);
      expect(question.statusCode, question.body).toBe(201);
      const created = question.json<QuestionSummary>();
      questionId = created.question.id;
      expect(created.currentAssignment?.localId).toBe(localProfile?.id);
      const answer = await post("/api/answers", { assignmentId: created.currentAssignment?.id,
        text: "The bakeries on the side streets have affordable options.", templateId: null, archive: true }, localCookie);
      expect(answer.statusCode, answer.body).toBe(201);

      expect((await post("/api/auth/request-password-reset", { email: localEmail })).statusCode).toBe(204);
      const resetToken = emailToken(localEmail, "yeni-sifre");
      expect((await post("/api/auth/reset-password", { token: resetToken, newPassword: nextPassword.slice(1) })).statusCode).toBe(400);
      expect((await post("/api/auth/reset-password", { token: resetToken, newPassword: nextPassword })).statusCode).toBe(204);
      expect(await session(localCookie)).toBeNull();
      expect((await post("/api/auth/reset-password", { token: resetToken, newPassword: password })).statusCode).toBe(400);
      expect((await post("/api/auth/sign-in/email", { email: localEmail, password })).statusCode).toBe(401);
      expect((await post("/api/auth/sign-in/email", { email: localEmail, password: nextPassword })).statusCode).toBe(204);
    } finally {
      await productionApp.close();
      if (questionId) await db.delete(questions).where(eq(questions.id, questionId));
      await db.delete(users).where(inArray(users.email, [localEmail, touristEmail]));
    }
  });

  beforeAll(async () => {
    await runMigrations(testUrl!);
    await seedDemoUsers(db);
    await seedDemoUsers(db);
  });

  afterAll(async () => {
    await app.close();
    await pool.end();
  });

  it("counts one like per viewer and rejects inaccessible or self-authored answers", async () => {
    const owner = await signin("efe");
    const author = await signin("mert");
    const reader = await signin("nevin");
    const assignee = await signin("caglar");
    const questionIds = [newId(), newId()];
    const publicId = newId();
    const privateId = newId();
    const like = (id: string, headers?: typeof owner) => app.inject({ method: "POST", url: `/api/answers/${id}/like`, headers });
    const profile = async (headers: typeof owner) => {
      const response = await app.inject({ url: "/api/locals/mert", headers });
      expect(response.statusCode, response.body).toBe(200);
      return response.json<LocalProfile>();
    };
    try {
      await db.insert(questions).values(questionIds.map((id): typeof questions.$inferInsert => ({
        id, touristId: "efe", city: "istanbul", text: "Where can I find dinner tonight?",
        topic: "local_food", budget: "low", status: "answered",
      })));
      await db.insert(answers).values([publicId, privateId].map((id, index) => ({
        id, questionId: questionIds[index]!, localId: "mert", text: "Try the market near the pier.", archived: id === publicId,
      })));
      const now = new Date();
      await db.insert(assignments).values({
        id: newId(), questionId: questionIds[1]!, localId: "caglar", attempt: 1, status: "expired",
        assignedAt: now, deadline: now, resolvedAt: now,
      });
      const before = await profile(reader);
      expect((await like(publicId)).statusCode).toBe(401);
      expect((await like(publicId, author)).statusCode).toBe(403);
      expect((await like(privateId, reader)).statusCode).toBe(403);
      expect((await app.inject({ url: `/api/questions/${questionIds[0]}`, headers: reader })).statusCode).toBe(403);

      for (const response of await Promise.all([like(publicId, reader), like(publicId, reader)])) {
        expect(response.statusCode, response.body).toBe(200);
        expect(response.json()).toEqual({ usefulCount: 1, likedByMe: true });
      }
      const afterReader = await profile(reader);
      expect(afterReader.stats).toEqual(before.stats);
      expect(afterReader.progress.xp).toBe(before.progress.xp + 5);
      expect(afterReader.recentAnswers).toContainEqual(expect.objectContaining({ answer: expect.objectContaining({ id: publicId }), likedByMe: true, usefulCount: 1 }));
      const publicPage = await app.inject({ url: "/api/archive/popular?city=istanbul", headers: reader });
      expect(publicPage.json().items).toContainEqual(expect.objectContaining({ answer: expect.objectContaining({ id: publicId }), likedByMe: true, usefulCount: 1 }));

      expect((await like(publicId, owner)).json()).toEqual({ usefulCount: 2, likedByMe: true });
      expect((await app.inject({
        method: "POST", url: `/api/answers/${publicId}/rating`, headers: owner,
        payload: { useful: true, upToDate: null, trustworthy: null },
      })).statusCode).toBe(200);
      expect((await like(publicId, owner)).json()).toEqual({ usefulCount: 2, likedByMe: true });
      expect((await like(privateId, assignee)).json()).toEqual({ usefulCount: 1, likedByMe: true });
      const thread = await app.inject({ url: `/api/questions/${questionIds[1]}`, headers: assignee });
      expect(thread.json<QuestionThread>().items).toContainEqual(expect.objectContaining({ type: "answer", usefulCount: 1, likedByMe: true }));
      expect((await profile(reader)).progress.xp).toBe(before.progress.xp + 15);
    } finally {
      await db.delete(questions).where(inArray(questions.id, questionIds));
      for (const headers of [owner, author, reader, assignee]) {
        await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
      }
    }
  });

  it("lists the seeded profiles without exposing emails or duplicates", async () => {
    const response = await app.inject("/api/auth/demo/users");
    expect(response.statusCode).toBe(200);
    const users = response.json<{ id: string }[]>();
    expect(users.slice(0, 3).map(({ id }) => id)).toEqual(["efe", "nevin", "mert"]);
    expect(new Set(users.map(({ id }) => id)).size).toBe(users.length);
    expect(users.every((user) => !("email" in user))).toBe(true);
  });

  it("signs in, changes session preferences and revokes the cookie on sign-out", async () => {
    const before = await app.inject("/api/me/session");
    expect(before.statusCode).toBe(200);
    expect(before.json()).toBeNull();

    const login = await app.inject({
      method: "POST", url: "/api/auth/demo/sign-in", payload: { userId: "efe" }, headers: { origin: baseURL },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json()).toMatchObject({ user: { id: "efe" }, currentCity: "istanbul", roleOverride: null });
    expect(login.json().user).not.toHaveProperty("email");
    const token = login.cookies.find(({ name }) => name.endsWith(".session_token"));
    expect(token?.httpOnly).toBe(true);
    if (!token) throw new Error("Expected a session cookie.");
    const headers = { cookie: `${token.name}=${encodeURIComponent(token.value)}`, origin: baseURL };

    const current = await app.inject({ url: "/api/me/session", headers });
    expect(current.json()).toEqual(login.json());
    expect(current.headers["cache-control"]).toBe("no-store");
    const tampered = await app.inject({ url: "/api/me/session", headers: { cookie: `${token.name}=invalid` } });
    expect(tampered.json()).toBeNull();

    const combined = await app.inject({
      method: "PATCH", url: "/api/me/session", headers, payload: { currentCity: "izmir", roleOverride: "local" },
    });
    expect(combined.json()).toMatchObject({ currentCity: "izmir", roleOverride: "local" });

    const cityOnly = await app.inject({
      method: "PATCH", url: "/api/me/session", headers, payload: { currentCity: "ankara" },
    });
    expect(cityOnly.json()).toMatchObject({ currentCity: "ankara", roleOverride: "local" });
    expect((await app.inject({ url: "/api/me/session", headers })).json()).toEqual(cityOnly.json());

    const logout = await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    expect(logout.statusCode).toBe(200);
    expect(logout.cookies.some((cookie) => cookie.name === token.name && cookie.maxAge === 0)).toBe(true);
    expect((await app.inject({ url: "/api/me/session", headers })).json()).toBeNull();
  });

  it("rejects untrusted origins, unknown demo accounts and unauthenticated writes", async () => {
    const untrusted = await app.inject({
      method: "POST", url: "/api/auth/demo/sign-in",
      headers: { origin: "https://example.invalid" }, payload: { userId: "efe" },
    });
    expect(untrusted.statusCode).toBe(403);
    expect(untrusted.cookies).toHaveLength(0);

    const missing = await app.inject({
      method: "POST", url: "/api/auth/demo/sign-in", payload: { userId: "not-a-demo-user" },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ code: "NOT_FOUND", message: "Kullanıcı bulunamadı." });
    expect(missing.cookies).toHaveLength(0);

    const anonymous = await app.inject({ method: "PATCH", url: "/api/me/session", payload: { currentCity: "izmir" } });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json()).toMatchObject({ code: "UNAUTHENTICATED", message: "Önce giriş yap." });
  });

  it("persists partial settings for the signed-in user and updates the inbox limit", async () => {
    const path = "/api/me/settings";
    const userId = "mert";
    expect((await app.inject({ method: "PATCH", url: path, payload: { dailyLimit: 1 } })).statusCode).toBe(401);
    const owner = await signin(userId);
    const other = await signin("efe");
    const [original] = await db.select({
      dailyLimit: users.dailyLimit, homeDistrict: users.homeDistrict, interests: users.interests,
      name: users.name, color: users.color, updatedAt: users.updatedAt,
    }).from(users).where(eq(users.id, userId));
    if (!original) throw new Error("Expected a seeded user.");
    const patch = (payload: object) => app.inject({ method: "PATCH", url: path, headers: owner, payload });
    const getSession = async (headers: typeof owner) => (await app.inject({ url: "/api/me/session", headers })).json();
    try {
      const initial = await getSession(owner);
      const otherBefore = await getSession(other);
      expect((await patch({ dailyLimit: 6, homeDistrict: null })).statusCode).toBe(400);
      expect((await patch({ interests: ["invalid"] })).statusCode).toBe(400);
      expect((await patch({ name: " ", color: "invalid" })).statusCode).toBe(400);
      expect((await patch({})).json()).toEqual(initial.user);

      const response = await patch({ dailyLimit: 1, id: "efe", homeCity: "berlin" });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({ ...initial.user, dailyLimit: 1 });
      expect(response.json()).not.toHaveProperty("email");
      const inbox = await app.inject({ url: "/api/inbox", headers: owner });
      expect(inbox.json<InboxView>().capacity.limit).toBe(1);

      const cleared = await patch({ homeDistrict: null, interests: [] });
      expect(cleared.statusCode).toBe(200);
      expect(cleared.json()).toMatchObject({ dailyLimit: 1, homeDistrict: null, interests: [] });
      const saved = await patch({ homeDistrict: "moda", interests: ["local_food"] });
      expect(saved.statusCode).toBe(200);
      expect(saved.json()).toEqual({ ...initial.user, dailyLimit: 1, homeDistrict: "moda", interests: ["local_food"] });
      const renamed = await patch({ name: "  Mert Demo  ", color: "deniz" });
      expect(renamed.statusCode).toBe(200);
      expect(renamed.json()).toEqual({ ...saved.json(), name: "Mert Demo", color: "deniz" });
      expect(await getSession(owner)).toEqual({ ...initial, user: renamed.json() });
      expect(await getSession(other)).toEqual(otherBefore);

      const openapi = (await app.inject("/api/docs/json")).json();
      expect(openapi.paths[path].patch.responses).toHaveProperty("200");
    } finally {
      await db.update(users).set(original).where(eq(users.id, userId));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: other });
    }
  });

  it("uploads a resized WebP avatar without metadata and removes the previous object", async () => {
    const url = "/api/me/avatar";
    const userId = "mert";
    const boundary = "lokale-avatar-test";
    const headers = await signin(userId);
    const [original] = await db.select({ image: users.image, updatedAt: users.updatedAt }).from(users).where(eq(users.id, userId));
    if (!original) throw new Error("Expected a seeded user.");
    const upload = (image: Buffer, mime: string) => app.inject({
      method: "POST", url, headers: { ...headers, "content-type": `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="photo.jpg"\r\nContent-Type: ${mime}\r\n\r\n`),
        image, Buffer.from(`\r\n--${boundary}--\r\n`),
      ]),
    });

    try {
      expect((await app.inject({ method: "DELETE", url })).statusCode).toBe(401);
      expect((await app.inject({ method: "POST", url, headers, payload: {} })).statusCode).toBe(400);
      const jpeg = await sharp({ create: { width: 400, height: 320, channels: 3, background: "blue" } })
        .jpeg().withExif({ IFD0: { Artist: "Avatar metadata test" } }).toBuffer();
      expect((await sharp(jpeg).metadata()).exif).toBeDefined();
      expect((await upload(jpeg, "image/png")).statusCode).toBe(400);
      expect((await upload(Buffer.alloc(AVATAR_MAX_BYTES + 10), "image/jpeg")).statusCode).toBe(413);
      expect(avatarObjects.size).toBe(0);

      const first = await upload(jpeg, "image/jpeg");
      expect(first.statusCode).toBe(200);
      const { avatarUrl } = first.json<{ avatarUrl: string }>();
      const image = await sharp(avatarObjects.get(avatarUrl)!).metadata();
      expect(image).toMatchObject({ format: "webp", width: 256, height: 256 });
      expect(image.exif).toBeUndefined();
      const getSession = () => app.inject({ url: "/api/me/session", headers });
      expect((await getSession()).json()).toMatchObject({ user: { avatarUrl } });

      const replacement = await upload(jpeg, "image/jpeg");
      expect(replacement.statusCode).toBe(200);
      const newerUrl = replacement.json<{ avatarUrl: string }>().avatarUrl;
      expect(newerUrl).not.toBe(avatarUrl);
      expect([...avatarObjects.keys()]).toEqual([newerUrl]);
      expect((await getSession()).json()).toMatchObject({ user: { avatarUrl: newerUrl } });

      const removed = await app.inject({ method: "DELETE", url, headers });
      expect(removed.statusCode).toBe(204);
      expect(removed.body).toBe("");
      expect((await app.inject({ method: "DELETE", url, headers })).statusCode).toBe(204);
      expect((await getSession()).json()).toMatchObject({ user: { avatarUrl: null } });
      expect(avatarObjects.size).toBe(0);
    } finally {
      avatarObjects.clear();
      await db.update(users).set(original).where(eq(users.id, userId));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("omits demo and raw Better Auth endpoints in production", async () => {
    const productionApp = buildServer({
      logger: false, auth: { db, baseURL: "https://example.invalid", secret, demo: true, production: true },
    });
    try {
      expect((await productionApp.inject("/api/auth/demo/users")).statusCode).toBe(404);
      expect((await productionApp.inject({ method: "POST", url: "/api/auth/demo/sign-in" })).statusCode).toBe(404);
      expect((await productionApp.inject("/api/auth/get-session")).statusCode).toBe(404);
      expect((await productionApp.inject("/api/dev/state")).statusCode).toBe(404);
      expect((await productionApp.inject({ method: "POST", url: "/api/dev/reset" })).statusCode).toBe(404);
    } finally {
      await productionApp.close();
    }
  });

  it("creates, assigns, answers and reads a question using signed sessions", async () => {
    const payload = {
      city: "istanbul", district: "kadikoy", text: "Where can I find an affordable dinner?",
      topic: "local_food", budget: "low", touristId: "nevin",
    };
    const anonymous = await app.inject({ method: "POST", url: "/api/questions", payload });
    expect(anonymous.statusCode).toBe(401);
    expect((await app.inject("/api/questions/mine")).statusCode).toBe(401);

    const owner = await signin("efe");
    const other = await signin("nevin");
    const outsider = await signin("fatih");
    let createdId: string | undefined;
    let assigned: Awaited<ReturnType<typeof signin>> | undefined;
    try {
      const invalid = await app.inject({
        method: "POST", url: "/api/questions", headers: owner, payload: { ...payload, text: "short" },
      });
      expect(invalid.statusCode).toBe(400);

      const response = await app.inject({ method: "POST", url: "/api/questions", headers: owner, payload });
      expect(response.statusCode).toBe(201);
      const result = response.json<QuestionSummary>();
      createdId = result.question.id;
      expect(result.question).toMatchObject({ touristId: "efe", status: "assigned" });
      expect(result.currentAssignment?.local).toBeDefined();
      expect(result.currentAssignment?.local).not.toHaveProperty("email");

      const mine = await app.inject({ url: "/api/questions/mine", headers: owner });
      expect(mine.statusCode).toBe(200);
      expect(mine.json()).toContainEqual(result);
      const theirs = await app.inject({ url: "/api/questions/mine", headers: other });
      expect(theirs.statusCode).toBe(200);
      expect(theirs.json<QuestionSummary[]>().some(({ question }) => question.id === createdId)).toBe(false);

      const openapi = await app.inject("/api/docs/json");
      expect(openapi.statusCode).toBe(200);
      expect(openapi.json().paths["/api/questions"].post.responses).toHaveProperty("201");
      expect(openapi.json().paths["/api/answers"].post.responses).toHaveProperty("201");
      const current = result.currentAssignment!;
      expect(current.deadline - current.assignedAt).toBe(10 * 60_000);
      assigned = await signin(current.localId);
      const path = `/api/questions/${createdId}`;
      const inbox = await app.inject({ url: "/api/inbox", headers: assigned });
      expect(inbox.statusCode).toBe(200);
      expect(inbox.json<InboxView>().pending.some(({ assignment }) => assignment.id === current.id)).toBe(true);
      expect((await app.inject({ url: path, headers: owner })).statusCode).toBe(200);
      expect((await app.inject({ url: "/api/questions/missing", headers: owner })).statusCode).toBe(404);
      expect((await app.inject({ url: path, headers: outsider })).statusCode).toBe(403);

      const answerBody = { assignmentId: current.id, text: "Try the market near the pier.", templateId: null, archive: false };
      const forbidden = await app.inject({ method: "POST", url: "/api/answers", headers: owner, payload: answerBody });
      expect(forbidden.statusCode).toBe(403);
      const responseAnswer = await app.inject({ method: "POST", url: "/api/answers", headers: assigned, payload: answerBody });
      expect(responseAnswer.statusCode).toBe(201);
      const answer = responseAnswer.json<Answer>();
      expect(answer.localId).toBe(current.localId);

      const read = await app.inject({ url: path, headers: owner });
      expect(read.statusCode).toBe(200);
      const thread = read.json<QuestionThread>();
      expect(thread.question.status).toBe("answered");
      expect(thread.items).toContainEqual(expect.objectContaining({ type: "answer", answer }));
      expect(thread.currentAssignment).toBeNull();
      const notes = await app.inject({ url: "/api/notifications", headers: owner });
      expect(notes.json<NotificationPage>().items).toContainEqual(expect.objectContaining({
        questionId: createdId, kind: "answer_received", actor: expect.objectContaining({ id: current.localId }), read: false,
      }));
    } finally {
      if (createdId) await db.delete(questions).where(eq(questions.id, createdId));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: other });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: outsider });
      if (assigned) await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: assigned });
    }
  });

  it("lets only the question owner rate an answer once and counts only useful votes in the local score", async () => {
    const questionIds = [newId(), newId(), newId()];
    const answerIds = [newId(), newId(), newId()] as const;
    const [skipped, unhelpful, helpful] = answerIds;
    const owner = await signin("efe");
    const local = await signin("nevin");
    const blank = { useful: null, upToDate: null, trustworthy: null };
    const path = (id: string) => `/api/answers/${id}/rating`;
    const rate = (id: string, headers: typeof owner, payload: object) =>
      app.inject({ method: "POST", url: path(id), headers, payload });
    try {
      expect((await app.inject({ method: "POST", url: path(helpful), payload: blank })).statusCode).toBe(401);
      await db.insert(questions).values(questionIds.map((id): typeof questions.$inferInsert => ({
        id, touristId: "efe", city: "istanbul", text: "Where can I find dinner tonight?",
        topic: "local_food", budget: "low", status: "answered",
      })));
      await db.insert(answers).values(answerIds.map((id, index) => ({
        id, questionId: questionIds[index]!, localId: "nevin", text: "Try the market near the pier.",
      })));

      expect((await rate(helpful, local, blank)).statusCode).toBe(403);
      expect((await rate("missing", owner, blank)).statusCode).toBe(404);
      expect((await rate(helpful, owner, { ...blank, useful: "true" })).statusCode).toBe(400);

      const skippedRating = await rate(skipped, owner, { ...blank, upToDate: true });
      expect(skippedRating.statusCode).toBe(200);
      expect(skippedRating.json()).toMatchObject({
        rating: { answerId: skipped, useful: null, upToDate: true, trustworthy: null }, localScore: null,
      });
      const negative = await rate(unhelpful, owner, { ...blank, useful: false });
      expect(negative.statusCode).toBe(200);
      expect(negative.json()).toMatchObject({ localScore: 0 });

      const positiveVote = { ...blank, useful: true, trustworthy: false, answerId: unhelpful };
      const attempts = await Promise.all([rate(helpful, owner, positiveVote), rate(helpful, owner, positiveVote)]);
      const [success, duplicate] = attempts.toSorted((a, b) => a.statusCode - b.statusCode);
      expect(success?.statusCode).toBe(200);
      expect(success?.json()).toMatchObject({
        rating: { answerId: helpful, touristId: "efe", useful: true, upToDate: null, trustworthy: false },
        localScore: 50,
      });
      expect(duplicate?.statusCode).toBe(409);
      expect(duplicate?.json()).toMatchObject({ code: "ALREADY_RATED" });

      const profile = await app.inject({ url: "/api/locals/nevin", headers: owner });
      expect(profile.statusCode).toBe(200);
      expect(profile.json<LocalProfile>().stats).toMatchObject({ localScore: 50, answeredCount: 3, ratedCount: 2 });
      expect(profile.json<LocalProfile>().progress).toEqual({
        xp: 35, level: 1, levelXp: 35, xpPerLevel: 50, badges: ["first_step"],
      });
      const read = (headers: typeof owner) => app.inject({ url: `/api/questions/${questionIds[2]}`, headers });
      expect((await read(owner)).json<QuestionThread>().myRating).toEqual(success?.json().rating);
      expect((await read(local)).json<QuestionThread>().myRating).toBeNull();
      const notifyLocal = await app.inject({ url: "/api/notifications", headers: local });
      const sent = notifyLocal.json<NotificationPage>().items.filter(({ questionId }) => questionIds.includes(questionId));
      expect(sent).toEqual([expect.objectContaining({ kind: "answer_rated", questionId: questionIds[2], actor: expect.objectContaining({ id: "efe" }) })]);

      const openapi = (await app.inject("/api/docs/json")).json();
      expect(openapi.paths[path("{id}")].post.responses).toHaveProperty("200");
    } finally {
      await db.delete(questions).where(inArray(questions.id, questionIds));
      for (const headers of [owner, local]) await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("searches archived Turkish questions and pages through popular answers without repeating ties", async () => {
    const city = newId();
    const fixtures = Array.from({ length: 12 }, (_, index) => ({
      questionId: newId(), answerId: newId(), index,
    }));
    const questionIds = fixtures.map(({ questionId }) => questionId);
    const headers = await signin("efe");
    const popularPath = `/api/archive/popular?city=${city}`;
    const similarPath = `/api/questions/similar?city=${city}&text=${encodeURIComponent("balık limanında")}&topic=local_food`;
    const list = async (url: string) => {
      const response = await app.inject({ url, headers });
      expect(response.statusCode).toBe(200);
      return response.json<{ items: ArchivedAnswer[]; nextCursor: string | null }>();
    };
    try {
      expect((await app.inject(popularPath)).statusCode).toBe(401);
      expect((await app.inject(similarPath)).statusCode).toBe(401);
      await db.insert(questions).values(fixtures.map(({ questionId, index }): typeof questions.$inferInsert => ({
        id: questionId, touristId: "efe", city: index === 11 ? "istanbul" : city,
        text: index === 3 ? "Tarihi müze" : "Taze balıklar nerede satılıyor?",
        topic: index === 9 ? "route" : "local_food", budget: index === 8 ? "high" : "low", status: "answered",
      })));
      await db.insert(answers).values(fixtures.map(({ questionId, answerId, index }) => ({
        id: answerId, questionId, localId: "mert", text: "Try the market near the pier.", archived: index !== 10,
      })));
      await db.insert(ratings).values({ id: newId(), answerId: fixtures[0]!.answerId, touristId: "efe", useful: true });

      const first = await list(popularPath);
      expect(first.items).toHaveLength(8);
      expect(first.items[0]).toMatchObject({ questionId: questionIds[0], usefulCount: 1 });
      expect(first.nextCursor).toBeTruthy();
      const second = await list(`${popularPath}&cursor=${first.nextCursor}`);
      expect(second.items).toHaveLength(2);
      expect(second.nextCursor).toBeNull();
      expect([...first.items, ...second.items].map(({ questionId }) => questionId).sort()).toEqual(questionIds.slice(0, 10).sort());
      const filtered = await list(`${popularPath}&topic=local_food&budget=high`);
      expect(filtered.items.map(({ questionId }) => questionId)).toEqual([questionIds[8]]);
      expect((await app.inject({ url: `${popularPath}&cursor=broken`, headers })).statusCode).toBe(400);

      const response = await app.inject({ url: similarPath, headers });
      expect(response.statusCode).toBe(200);
      // RAG sağlayıcısı yok → tam metin araması (ADR-039'daki yedek yol); yinelenen uyarısı verilmez
      const { items: matches, duplicate } = response.json<SimilarAnswers>();
      expect(duplicate).toBeNull();
      expect(matches).toHaveLength(3);
      expect(matches.every(({ similarity }) => similarity === null)).toBe(true);
      expect(matches.every(({ questionId, topic, answer }) => questionIds.slice(0, 9).includes(questionId)
        && questionId !== questionIds[3] && topic === "local_food" && answer.archived)).toBe(true);
      const empty = await app.inject({ url: `/api/questions/similar?city=${city}&text=%21`, headers });
      expect(empty.statusCode).toBe(200);
      expect(empty.json()).toEqual({ items: [], duplicate: null });
    } finally {
      await db.delete(questions).where(inArray(questions.id, questionIds));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("issues a signed five-minute realtime token for the current account", async () => {
    const url = "/api/realtime/token";
    expect((await app.inject({ method: "POST", url })).statusCode).toBe(401);
    const headers = await signin("efe");
    const unconfigured = buildServer({ logger: false, auth: { db, baseURL, secret, demo: true, production: false } });
    try {
      const before = Date.now();
      const response = await app.inject({ method: "POST", url, headers });
      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toBe("no-store");
      const { token, expiresAt } = response.json<RealtimeTokenResponse>();
      const [header, payload, signature] = token.split(".");
      expect(JSON.parse(Buffer.from(header!, "base64url").toString("utf8"))).toMatchObject({ alg: "HS256" });
      const claims = JSON.parse(Buffer.from(payload!, "base64url").toString("utf8"));
      expect(claims).toMatchObject({ sub: "efe", exp: Math.floor(expiresAt / 1000) });
      expect(claims.exp - claims.iat).toBe(REALTIME_TOKEN_TTL_MS / 1000);
      expect(expiresAt).toBeGreaterThanOrEqual(before + REALTIME_TOKEN_TTL_MS);
      expect(signature).toBe(createHmac("sha256", realtimeTokenSecret).update(`${header}.${payload}`).digest("base64url"));
      expect((await unconfigured.inject({ method: "POST", url, headers })).statusCode).toBe(503);
    } finally {
      await unconfigured.close();
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("publishes local itineraries, pages by author or city and restricts changes to the author", async () => {
    const author = await signin("mert");
    const tourist = await signin("efe");
    const anotherLocal = await signin("nevin");
    const path = "/api/itineraries";
    const text = "1. Moda İskelesi\nGeçirilecek süre: 30 dakika";
    const ids: string[] = [];
    const create = (headers: typeof author, title: string, key: string) =>
      app.inject({ method: "POST", url: path, headers: { ...headers, [IDEMPOTENCY_HEADER]: key }, payload: { title, text } });
    try {
      expect((await app.inject(`${path}?city=istanbul`)).statusCode).toBe(401);
      expect((await create(tourist, "Turist rotası", newId())).statusCode).toBe(403);
      expect((await create(author, "  ", newId())).statusCode).toBe(400);
      expect((await app.inject({ url: `${path}?city=istanbul&localId=mert`, headers: tourist })).statusCode).toBe(400);
      const key = newId();
      const first = await create(author, "  Moda sahil rotası  ", key);
      expect(first.statusCode, first.body).toBe(201);
      const { id } = first.json<{ id: string }>();
      ids.push(id);
      const repeat = await create(author, "  Moda sahil rotası  ", key);
      expect(repeat.json()).toEqual({ id });
      expect(repeat.headers[IDEMPOTENCY_REPLAYED_HEADER]).toBe("true");
      const second = await create(author, "Sahil boyunca yürüyüş", newId());
      expect(second.statusCode, second.body).toBe(201);
      ids.push(second.json<{ id: string }>().id);

      const page = await app.inject({ url: `${path}?city=istanbul&limit=1`, headers: tourist });
      expect(page.statusCode, page.body).toBe(200);
      expect(page.json().items).toHaveLength(1);
      const next = page.json().nextCursor;
      expect(next).toBeTruthy();
      const later = await app.inject({ url: `${path}?city=istanbul&limit=1&cursor=${encodeURIComponent(next)}`, headers: tourist });
      expect(new Set([page.json().items[0].id, later.json().items[0].id])).toEqual(new Set(ids));
      expect(later.json().nextCursor).toBeNull();
      const profile = await app.inject({ url: `${path}?localId=mert`, headers: tourist });
      const entries = profile.json().items;
      expect(entries).toEqual(expect.arrayContaining([expect.objectContaining({ id, title: "Moda sahil rotası", text, city: "istanbul", author: expect.objectContaining({ id: "mert" }) })]));
      expect(entries[0].author).not.toHaveProperty("email");
      expect((await app.inject({ url: `${path}?city=ankara`, headers: tourist })).json().items).toEqual([]);

      const itemPath = `${path}/${id}`;
      const payload = { title: "Güncellenen rota", text };
      expect((await app.inject({ method: "PATCH", url: itemPath, headers: anotherLocal, payload })).statusCode).toBe(404);
      expect((await app.inject({ method: "DELETE", url: itemPath, headers: anotherLocal })).statusCode).toBe(404);
      expect((await app.inject({ method: "PATCH", url: itemPath, headers: author, payload })).statusCode).toBe(204);
      const updated = await app.inject({ url: `${path}?localId=mert`, headers: tourist });
      expect(updated.json().items).toContainEqual(expect.objectContaining({ id, ...payload }));
      expect((await app.inject({ method: "DELETE", url: itemPath, headers: author })).statusCode).toBe(204);
      const remaining = await app.inject({ url: `${path}?localId=mert`, headers: tourist });
      expect(remaining.json().items.map((entry: { id: string }) => entry.id)).toEqual([ids[1]]);
    } finally {
      if (ids.length) await db.delete(itineraries).where(inArray(itineraries.id, ids));
      for (const headers of [author, tourist, anotherLocal]) {
        await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
      }
    }
  });

  it("pages private lists and the eligible pool without dropping tied rows", async () => {
    const owner = await signin("efe");
    const local = await signin("mert");
    const [waitingA, waitingB, answeredA, answeredB] = Array.from({ length: 4 }, newId) as [string, string, string, string];
    const ids = [waitingA, waitingB, answeredA, answeredB];
    const answered = [answeredA, answeredB];
    const blockedIds = ["nevin", "caglar"];
    const createdAt = new Date("2026-01-02T03:04:05.123Z");
    const verifyPages = async <T>(
      path: string, headers: typeof owner, project: (item: T) => string, status?: "waiting" | "answered",
    ) => {
      const legacy = await app.inject({ url: path, headers });
      expect(legacy.statusCode).toBe(200);
      const filters = status ? `&status=${status}` : "";
      const expected = legacy.json<T[]>().filter((item) => !status
        || ((item as QuestionSummary).question.status === "answered") === (status === "answered")).map(project);
      const paged: string[] = [];
      let cursor: string | null = null;
      for (let i = 0; i < Math.max(1, expected.length); i++) {
        const response = await app.inject({ url: `${path}?limit=1${filters}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`, headers });
        expect(response.statusCode, response.body).toBe(200);
        const page: ListPage<T> = response.json();
        expect(page.items.length).toBeLessThanOrEqual(1);
        if (path === "/api/pool") expect(response.json<PoolPage>().totalCount).toBe(cursor ? null : expected.length);
        paged.push(...page.items.map(project));
        cursor = page.nextCursor;
        if (!cursor) break;
      }
      expect(cursor).toBeNull();
      expect(paged).toEqual(expected);
      expect((await app.inject({ url: `${path}?cursor=broken`, headers })).statusCode).toBe(400);
      const invalidDate = encodeURIComponent(JSON.stringify(["0000-01-01T00:00:00.000000Z", "test"]));
      expect((await app.inject({ url: `${path}?cursor=${invalidDate}`, headers })).statusCode).toBe(400);
      return paged;
    };
    try {
      await db.insert(questions).values(ids.map((id): typeof questions.$inferInsert => ({
        id, createdAt, touristId: "efe", city: "istanbul", text: "Pagination test question",
        topic: "local_food", budget: "low", status: answered.includes(id) ? "answered" : "open_pool",
      })));
      // Both rows map to the same millisecond in JavaScript.
      await db.update(questions).set({ createdAt: sql`${createdAt.toISOString()}::timestamptz + interval '1 microsecond'` }).where(eq(questions.id, waitingA));
      await db.insert(answers).values(answered.map((questionId) => ({
        id: newId(), createdAt, questionId, localId: "mert", text: "Pagination test answer", archived: false,
      })));
      await db.insert(blocks).values(blockedIds.map((blockedId) => ({ blockerId: "efe", blockedId, createdAt })));

      const waiting = await verifyPages<QuestionSummary>("/api/questions/mine", owner, ({ question }) => question.id, "waiting");
      expect(waiting.filter((id) => ids.includes(id))).toEqual([waitingA, waitingB]);
      const done = await verifyPages<QuestionSummary>("/api/questions/mine", owner, ({ question }) => question.id, "answered");
      expect(done).toEqual(expect.arrayContaining(answered));
      expect(await verifyPages<ArchivedAnswer>("/api/me/archive", local, ({ questionId }) => questionId)).toEqual(expect.arrayContaining(answered));
      const pool = await verifyPages<PoolItem>("/api/pool", local, ({ question }) => question.id);
      expect(pool.filter((id) => ids.includes(id))).toEqual([waitingB, waitingA]);
      expect(await verifyPages<{ user: { id: string } }>("/api/me/blocks", owner, ({ user }) => user.id)).toEqual(expect.arrayContaining(blockedIds));

      const statsPath = "/api/questions/mine/stats";
      expect((await app.inject(statsPath)).statusCode).toBe(401);
      const stats = await app.inject({ url: statsPath, headers: owner });
      expect(stats.statusCode).toBe(200);
      expect(stats.json()).toMatchObject({ asked: waiting.length + done.length, waiting: waiting.length, answered: done.length, cities: expect.arrayContaining(["istanbul"]) });
    } finally {
      await db.delete(blocks).where(and(eq(blocks.blockerId, "efe"), inArray(blocks.blockedId, blockedIds)));
      await db.delete(answers).where(inArray(answers.questionId, ids));
      await db.delete(questions).where(inArray(questions.id, ids));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: local });
    }
  });

  it("lists both archive states privately and lets only the answer author edit the answer", async () => {
    const listPath = "/api/me/archive";
    const older = { id: newId(), questionId: newId(), text: "Try the market near the pier.", archived: true };
    const newer = { id: newId(), questionId: newId(), text: "Try the cafe near the ferry.", archived: false };
    const synthetic = { id: newId(), questionId: newId(), text: "Synthetic answer for response statistics.", archived: false };
    const historyTouristId = "demo_seed_history";
    const testIds = [older.questionId, newer.questionId, synthetic.questionId];
    const editPath = `/api/answers/${older.id}`;
    const author = await signin("mert");
    const tourist = await signin("efe");
    const list = async (headers: typeof author) => {
      const response = await app.inject({ url: listPath, headers });
      expect(response.statusCode).toBe(200);
      return response.json<ArchivedAnswer[]>().filter(({ questionId }) => testIds.includes(questionId));
    };
    try {
      expect((await app.inject(listPath)).statusCode).toBe(401);
      expect((await app.inject({ method: "PATCH", url: editPath, payload: { archived: false } })).statusCode).toBe(401);
      await db.insert(users).values({
        id: historyTouristId, email: `${historyTouristId}@demo.local`, name: "Demo geçmişi",
        color: "kobalt", homeCity: historyTouristId,
      });
      await db.insert(questions).values(testIds.map((id): typeof questions.$inferInsert => ({
        id, touristId: id === synthetic.questionId ? historyTouristId : "efe",
        city: "istanbul", district: "kadikoy", text: "Where can I find dinner tonight?",
        topic: "local_food", budget: "low", status: "answered",
      })));
      const first = new Date("2026-11-30T09:00:00Z");
      const last = new Date("2026-11-30T09:01:00Z");
      await db.insert(answers).values([
        { ...older, localId: "mert", createdAt: first },
        { ...newer, localId: "mert", createdAt: last },
        { ...synthetic, localId: "mert", createdAt: last },
      ]);
      await db.insert(ratings).values([
        { id: newId(), answerId: older.id, touristId: "efe", useful: true },
        { id: newId(), answerId: newer.id, touristId: "efe", useful: false },
      ]);

      const items = await list(author);
      expect(items.map(({ answer }) => answer.id)).toEqual([newer.id, older.id]);
      expect(items[0]).toMatchObject({ usefulCount: 0, answer: { archived: false, createdAt: last.getTime() } });
      expect(items[1]).toMatchObject({
        questionId: older.questionId, questionText: "Where can I find dinner tonight?", topic: "local_food",
        budget: "low", district: "kadikoy", usefulCount: 1, answer: { archived: true },
        local: { id: "mert" },
      });
      expect(items[1]?.local).not.toHaveProperty("email");
      expect(await list(tourist)).toEqual([]);
      expect((await app.inject({ method: "PATCH", url: editPath, headers: tourist, payload: { archived: false } })).statusCode).toBe(403);
      expect((await app.inject({ method: "PATCH", url: "/api/answers/missing", headers: author, payload: { archived: true } })).statusCode).toBe(404);
      expect((await app.inject({ method: "PATCH", url: editPath, headers: author, payload: { archived: "false" } })).statusCode).toBe(400);
      expect((await app.inject({ method: "PATCH", url: editPath, headers: author, payload: {} })).statusCode).toBe(400);

      for (const archived of [false, false, true]) {
        const updated = await app.inject({ method: "PATCH", url: editPath, headers: author, payload: { archived } });
        expect(updated.statusCode).toBe(200);
        expect(updated.json<Answer>()).toMatchObject({ id: older.id, archived, text: older.text, editedAt: null });
        expect((await list(author))[1]?.answer).toMatchObject({ id: older.id, archived });
        const profile = await app.inject({ url: "/api/locals/mert", headers: tourist });
        expect(profile.statusCode).toBe(200);
        const recent = profile.json<LocalProfile>().recentAnswers.filter(({ questionId }) => testIds.includes(questionId));
        expect(recent.map(({ answer }) => answer.id)).toEqual(archived ? [older.id] : []);
      }
      const edited = await app.inject({
        method: "PATCH", url: editPath, headers: author, payload: { text: "  Check the shops by the pier.  ", archived: false },
      });
      expect(edited.statusCode).toBe(200);
      const answer = edited.json<Answer>();
      expect(answer).toMatchObject({ id: older.id, text: "Check the shops by the pier.", editedAt: expect.any(Number), archived: false });
      const repeated = await app.inject({ method: "PATCH", url: editPath, headers: author, payload: { text: answer.text } });
      expect(repeated.json()).toEqual(answer);
      expect((await list(author))[1]?.answer).toEqual(answer);
      const thread = await app.inject({ url: `/api/questions/${older.questionId}`, headers: tourist });
      expect(thread.json<QuestionThread>().items).toContainEqual(expect.objectContaining({ type: "answer", answer }));
      const openapi = (await app.inject("/api/docs/json")).json();
      expect(openapi.paths[listPath].get.responses).toHaveProperty("200");
      expect(openapi.paths["/api/answers/{id}"].patch.responses["200"]).toHaveProperty("content");
    } finally {
      await db.delete(questions).where(inArray(questions.id, testIds));
      await db.delete(users).where(eq(users.id, historyTouristId));
      for (const headers of [author, tourist]) await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("ranks available locals by median response time and checks capacity and blocks in both directions", async () => {
    const city = newId();
    const availablePath = `/api/locals/available?city=${city}`;
    const candidates = Array.from({ length: 10 }, () => ({
      id: newId(), questionId: newId(),
    }));
    const userIds = candidates.map(({ id }) => id);
    const extraQuestions = [newId(), newId(), newId()] as const;
    const questionIds = [...candidates.map(({ questionId }) => questionId), ...extraQuestions];
    const [blockedByTourist, blockedTourist, full, noHistory, firstAvailable] = candidates;
    const headers = await signin("efe");
    try {
      expect((await app.inject(availablePath)).statusCode).toBe(401);
      await db.insert(users).values(candidates.map(({ id }): typeof users.$inferInsert => ({
        id, name: "Local", email: `${id}@test.invalid`, color: "kobalt", homeCity: city, dailyLimit: 1, interests: ["route"],
      })));
      await db.insert(questions).values(questionIds.map((id): typeof questions.$inferInsert => ({
        id, touristId: "efe", city, text: "Where can I find dinner tonight?", topic: "local_food", budget: "low",
      })));
      const previousDay = Date.now() - 2 * 86_400_000;
      const history = candidates.flatMap(({ id, questionId }, index): (typeof assignments.$inferInsert)[] =>
        id === noHistory!.id ? [] : [{
          id: newId(), localId: id, questionId, attempt: 1, status: "answered",
          assignedAt: new Date(previousDay), deadline: new Date(previousDay + 30 * 60_000),
          resolvedAt: new Date(previousDay + (10 + index) * 60_000),
        }],
      );
      await db.insert(assignments).values([
        ...history,
        { id: newId(), localId: full!.id, questionId: extraQuestions[0], attempt: 1, assignedAt: new Date(), deadline: new Date(Date.now() + 60_000) },
        { id: newId(), localId: firstAvailable!.id, questionId: extraQuestions[1], attempt: 1, status: "expired",
          assignedAt: new Date(previousDay), deadline: new Date(previousDay + 60_000), resolvedAt: new Date(previousDay + 60_000) },
        { id: newId(), localId: firstAvailable!.id, questionId: extraQuestions[2], attempt: 1, status: "expired",
          assignedAt: new Date(previousDay - 60 * 86_400_000), deadline: new Date(previousDay - 59 * 86_400_000) },
      ]);
      await db.insert(blocks).values([
        { blockerId: "efe", blockedId: blockedByTourist!.id },
        { blockerId: blockedTourist!.id, blockedId: "efe" },
      ]);

      const available = await app.inject({ url: availablePath, headers });
      expect(available.statusCode).toBe(200);
      const locals = available.json<LocalSummary[]>();
      expect(locals.map(({ id, medianResponseMinutes }) => [id, medianResponseMinutes]))
        .toEqual(candidates.slice(4, 9).map(({ id }, index) => [id, 14 + index]));
      expect(locals[0]).not.toHaveProperty("email");
      expect((await app.inject({ url: "/api/locals/available?city=missing", headers })).json()).toEqual([]);
      expect((await app.inject({ url: "/api/locals/available", headers })).statusCode).toBe(400);

      const profilePath = `/api/locals/${firstAvailable!.id}`;
      expect((await app.inject(profilePath)).statusCode).toBe(401);
      const profile = await app.inject({ url: profilePath, headers });
      expect(profile.statusCode).toBe(200);
      expect(profile.json<LocalProfile>()).toMatchObject({
        topics: ["route"], medianResponseMinutes: 14, recentAnswers: [],
        stats: { medianResponseMinutes: 14, responseRate: 0.5, localScore: null, answeredCount: 0, ratedCount: 0 },
      });
      expect(profile.json()).not.toHaveProperty("email");
      expect((await app.inject({ url: "/api/locals/missing", headers })).statusCode).toBe(404);
    } finally {
      await db.delete(questions).where(inArray(questions.id, questionIds));
      await db.delete(users).where(inArray(users.id, userIds));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("reassigns a declined question or sends it to the pool when no other local qualifies", async () => {
    const path = (id: string) => `/api/assignments/${id}/decline`;
    const owner = await signin("fatih");
    const locals: Awaited<ReturnType<typeof signin>>[] = [];
    const createdIds: string[] = [];
    try {
      expect((await app.inject({ method: "POST", url: path("missing") })).statusCode).toBe(401);
      const missing = await app.inject({ method: "POST", url: path("missing"), headers: owner });
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toMatchObject({ code: "NOT_FOUND", message: "Atama bulunamadı." });

      for (const city of ["istanbul", "ankara"]) {
        const created = await app.inject({
          method: "POST", url: "/api/questions", headers: owner,
          payload: { city, district: null, topic: "local_food", budget: "low", text: "Where can I get an affordable dinner?" },
        });
        expect(created.statusCode).toBe(201);
        const { question, currentAssignment } = created.json<QuestionSummary>();
        createdIds.push(question.id);
        if (!currentAssignment) throw new Error(`Expected an assignment in ${city}.`);
        const local = await signin(currentAssignment.localId);
        locals.push(local);
        const url = path(currentAssignment.id);
        expect((await app.inject({ method: "POST", url, headers: owner })).statusCode).toBe(403);

        const results = await Promise.all([1, 2].map(() => app.inject({ method: "POST", url, headers: local })));
        expect(results.map(({ statusCode }) => statusCode).sort()).toEqual([204, 409]);
        expect(results.find(({ statusCode }) => statusCode === 204)?.body).toBe("");
        expect(results.find(({ statusCode }) => statusCode === 409)?.json()).toMatchObject({ code: "ASSIGNMENT_CLOSED" });

        const inbox = await app.inject({ url: "/api/inbox", headers: local });
        expect(inbox.json<InboxView>().pending.some(({ assignment }) => assignment.id === currentAssignment.id)).toBe(false);
        const thread = (await app.inject({ url: `/api/questions/${question.id}`, headers: owner })).json<QuestionThread>();
        expect(thread.assignments[0]).toMatchObject({ id: currentAssignment.id, status: "declined" });
        if (city === "istanbul") {
          expect(thread.question.status).toBe("assigned");
          expect(thread.assignments).toHaveLength(2);
          expect(thread.currentAssignment).toMatchObject({ attempt: 2, status: "pending" });
          expect(thread.currentAssignment?.localId).not.toBe(currentAssignment.localId);
        } else {
          expect(thread.question.status).toBe("open_pool");
          expect(thread.assignments).toHaveLength(1);
          expect(thread.currentAssignment).toBeNull();
        }
      }

      const openapi = (await app.inject("/api/docs/json")).json();
      expect(openapi.paths[path("{id}")].post.responses["204"]).not.toHaveProperty("content");
    } finally {
      for (const id of createdIds) await db.delete(questions).where(eq(questions.id, id));
      for (const headers of [owner, ...locals]) await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("lists private notifications and marks only the signed-in user's selected or all notifications read", async () => {
    const questionId = newId();
    const listPath = "/api/notifications";
    const readPath = "/api/notifications/read";
    expect((await app.inject(listPath)).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: readPath, payload: {} })).statusCode).toBe(401);

    const owner = await signin("efe");
    const other = await signin("mert");
    const ownerIds = Array.from({ length: 31 }, () => newId());
    const otherId = newId();
    const newerId = newId();
    const now = Date.now();
    const mark = (payload: object) => app.inject({ method: "POST", url: readPath, headers: owner, payload });
    try {
      await db.insert(questions).values({
        id: questionId, touristId: "efe", city: "istanbul", text: "Where can I find dinner tonight?",
        topic: "local_food", budget: "low",
      });
      const note = { questionId, kind: "assignment_expired" as const, text: "The assignment expired." };
      const fixtures = ownerIds.map((id, index) => ({ ...note, id, userId: "efe", createdAt: new Date(now + Math.floor(index / 2)) }));
      await db.insert(notifications).values([
        ...fixtures,
        { ...note, id: otherId, userId: "mert", createdAt: new Date(now) },
      ]);

      const list = await app.inject({ url: listPath, headers: owner });
      expect(list.statusCode).toBe(200);
      expect(list.headers["cache-control"]).toBe("no-store");
      const first = list.json<NotificationPage>();
      const items = first.items;
      const ordered = fixtures.toSorted((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id)).map(({ id }) => id);
      expect(items.map(({ id }) => id)).toEqual(ordered.slice(0, 20));
      expect(items[0]).toMatchObject({ actor: null, read: false, createdAt: now + 15, questionText: "Where can I find dinner tonight?" });
      expect(first.unreadCount).toBe(31);
      expect(first.nextCursor).toBeTruthy();
      await db.insert(notifications).values({ ...note, id: newerId, userId: "efe", createdAt: new Date(now + 1_000) });
      const nextUrl = `${listPath}?${new URLSearchParams({ cursor: first.nextCursor! })}`;
      const next = (await app.inject({ url: nextUrl, headers: owner })).json<NotificationPage>();
      expect(next.items.map(({ id }) => id)).toEqual(ordered.slice(20));
      expect(next.nextCursor).toBeNull();
      expect(next.unreadCount).toBe(32);
      expect((await app.inject({ url: `${listPath}?cursor=invalid`, headers: owner })).statusCode).toBe(400);
      expect((await app.inject({ url: `${listPath}?limit=51`, headers: owner })).statusCode).toBe(400);
      const narrow = (await app.inject({ url: `${listPath}?limit=1`, headers: owner })).json<NotificationPage>();
      expect(narrow.items.map(({ id }) => id)).toEqual([newerId]);
      expect((await mark({ ids: "invalid" })).statusCode).toBe(400);
      expect((await mark({ ids: [] })).statusCode).toBe(204);
      const selected = await mark({ ids: [items[0]!.id, otherId, "unknown"] });
      expect(selected.statusCode).toBe(204);
      expect(selected.body).toBe("");
      expect((await mark({ ids: [items[0]!.id] })).statusCode).toBe(204);
      const updated = (await app.inject({ url: listPath, headers: owner })).json<NotificationPage>();
      expect(updated.items.filter(({ read }) => read).map(({ id }) => id)).toEqual([items[0]!.id]);
      expect(updated.unreadCount).toBe(31);

      expect((await mark({})).statusCode).toBe(204);
      const stored = await db.select().from(notifications).where(eq(notifications.questionId, questionId));
      expect(stored.filter(({ read }) => read).map(({ id }) => id).sort()).toEqual([...ownerIds, newerId].sort());
      expect((await app.inject({ url: listPath, headers: owner })).json<NotificationPage>().unreadCount).toBe(0);
      const theirs = (await app.inject({ url: listPath, headers: other })).json<NotificationPage>();
      expect(theirs.items).toContainEqual(expect.objectContaining({ id: otherId, read: false }));

      const openapi = (await app.inject("/api/docs/json")).json();
      expect(openapi.paths[readPath].post.responses["204"]).not.toHaveProperty("content");
    } finally {
      await db.delete(questions).where(eq(questions.id, questionId));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: other });
    }
  });

  it("lists an eligible pool question and returns 409 to the next local after an answer", async () => {
    const questionId = newId();
    const payload = { text: "Try the market near the pier.", templateId: null, archive: false };
    const path = `/api/pool/${questionId}/answer`;
    expect((await app.inject("/api/pool")).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: path, payload })).statusCode).toBe(401);

    const first = await signin("mert");
    const other = await signin("nevin");
    const owner = await signin("efe");
    try {
      await db.insert(questions).values({
        id: questionId, touristId: "efe", city: "istanbul", text: "Where can I find dinner tonight?",
        topic: "local_food", budget: "low", status: "open_pool", pooledAt: new Date(),
      });
      const list = await app.inject({ url: "/api/pool", headers: first });
      expect(list.statusCode).toBe(200);
      expect(list.json<PoolItem[]>()).toContainEqual(expect.objectContaining({
        question: expect.objectContaining({ id: questionId, status: "open_pool" }),
      }));
      const created = await app.inject({ method: "POST", url: path, headers: first, payload: { ...payload, questionId: "ignored" } });
      expect(created.statusCode).toBe(201);
      expect(created.json<Answer>()).toMatchObject({ questionId, localId: "mert" });

      const late = await app.inject({ method: "POST", url: path, headers: other, payload });
      expect(late.statusCode).toBe(409);
      expect(late.json()).toMatchObject({ code: "QUESTION_CLOSED" });
      const updated = await app.inject({ url: "/api/pool", headers: other });
      expect(updated.json<PoolItem[]>().some(({ question }) => question.id === questionId)).toBe(false);
      const thread = await app.inject({ url: `/api/questions/${questionId}`, headers: owner });
      expect(thread.json<QuestionThread>()).toMatchObject({ question: { status: "answered" }, assignments: [] });
      const profile = await app.inject({ url: "/api/locals/mert", headers: owner });
      expect(profile.statusCode).toBe(200);
      expect(profile.json<LocalProfile>().progress).toMatchObject({ xp: 10, badges: ["first_step", "rabbit"] });
      const notifications = await app.inject({ url: "/api/notifications", headers: first });
      expect(notifications.statusCode).toBe(200);
      const earned = notifications.json<NotificationPage>().items.filter((item) => item.kind === "badge_earned");
      expect(earned.map((item) => item.text).sort()).toEqual([
        "Yeni bir rozet kazandın! Tavşan", "Yeni bir rozet kazandın! İlk Adım",
      ].sort());
      expect(earned.every((item) => !item.read && item.actor === null)).toBe(true);
    } finally {
      await db.delete(questions).where(eq(questions.id, questionId));
      for (const headers of [first, other, owner]) {
        await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
      }
    }
  });

  it("preserves an inferred local role and uses the selected city for pool reads and writes", async () => {
    const local = await signin("mert");
    const tourist = await signin("efe");
    const id = newId();
    const url = `/api/pool/${id}/answer`;
    const payload = { text: "Kreuzberg'de kanala doğru yürüyebilirsin.", templateId: null, archive: true };
    try {
      await db.insert(questions).values({
        id, touristId: "efe", city: "berlin", text: "Berlin'de nerede yürüyüş yapabilirim?",
        topic: "route", budget: "low", status: "open_pool", pooledAt: new Date(),
      });
      expect((await app.inject({ method: "POST", url, headers: local, payload })).statusCode).toBe(403);
      const moved = await app.inject({
        method: "PATCH", url: "/api/me/session", headers: local, payload: { currentCity: "berlin" },
      });
      expect(moved.statusCode).toBe(200);
      expect(moved.json()).toMatchObject({ currentCity: "berlin", roleOverride: "local", user: { homeCity: "istanbul" } });
      const list = await app.inject({ url: "/api/pool?limit=20", headers: local });
      expect(list.statusCode).toBe(200);
      expect(list.json().items).toContainEqual(expect.objectContaining({ question: expect.objectContaining({ id, city: "berlin" }) }));
      const otherPool = await app.inject({ url: "/api/pool", headers: tourist });
      expect(otherPool.json<PoolItem[]>().some(({ question }) => question.id === id)).toBe(false);
      expect((await app.inject({ method: "POST", url, headers: local, payload })).statusCode).toBe(201);
    } finally {
      await db.delete(questions).where(eq(questions.id, id));
      for (const headers of [local, tourist]) await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });

  it("keeps reporting and block retries safe through the authenticated API", async () => {
    const owner = await signin("efe");
    const description = `Report integration test ${newId()}`;
    const payload = { targetType: "user", targetId: "mert", reason: "spam", description };
    try {
      expect((await app.inject({ method: "POST", url: "/api/reports", payload })).statusCode).toBe(401);
      for (let i = 0; i < 2; i++) {
        const response = await app.inject({ method: "POST", url: "/api/reports", headers: owner, payload });
        expect(response.statusCode).toBe(204);
        expect(response.body).toBe("");
      }
      const invalidBlock = await app.inject({ method: "POST", url: "/api/me/blocks", headers: owner, payload: { userId: "missing" } });
      expect(invalidBlock.statusCode).toBe(404);
      expect(await db.select().from(reports).where(eq(reports.description, description))).toHaveLength(1);

      for (let i = 0; i < 2; i++) {
        const blocked = await app.inject({ method: "POST", url: "/api/me/blocks", headers: owner, payload: { userId: "mert" } });
        expect(blocked.statusCode).toBe(204);
      }
      const list = await app.inject({ url: "/api/me/blocks", headers: owner });
      expect(list.statusCode).toBe(200);
      expect(list.json().filter(({ user }: { user: { id: string } }) => user.id === "mert")).toHaveLength(1);
      for (let i = 0; i < 2; i++) {
        expect((await app.inject({ method: "DELETE", url: "/api/me/blocks/mert", headers: owner })).statusCode).toBe(204);
      }
      expect((await app.inject({ url: "/api/me/blocks", headers: owner })).json()).toEqual([]);

      const spec = await app.inject("/api/docs/json");
      expect(spec.statusCode).toBe(200);
      expect(spec.json().paths["/api/reports"].post.responses["204"]).not.toHaveProperty("content");
    } finally {
      await db.delete(reports).where(eq(reports.description, description));
      await app.inject({ method: "DELETE", url: "/api/me/blocks/mert", headers: owner });
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
    }
  });

  it("tekrar güvenliği: aynı Idempotency-Key ile tekrar edilen yazma bir kez işlenir (ADR-038)", async () => {
    const owner = await signin("efe");
    const text = `Tekrar güvenliği sorusu ${newId()}?`;
    const payload = { city: "istanbul", district: "kadikoy", text, topic: "local_food", budget: "low" };
    const ask = (key: string | null, body: object = payload) => app.inject({
      method: "POST", url: "/api/questions", payload: body,
      headers: key ? { ...owner, [IDEMPOTENCY_HEADER]: key } : owner,
    });
    const created = () => db.select({ id: questions.id }).from(questions).where(eq(questions.text, text));
    try {
      const key = newId();
      const first = await ask(key);
      expect(first.statusCode).toBe(201);
      expect(first.headers[IDEMPOTENCY_REPLAYED_HEADER]).toBeUndefined();

      const again = await ask(key);
      expect(again.statusCode).toBe(201);
      expect(again.headers[IDEMPOTENCY_REPLAYED_HEADER]).toBe("true");
      expect(again.json()).toEqual(first.json());
      expect(await created()).toHaveLength(1);

      const reused = await ask(key, { ...payload, text: `${text} başka` });
      expect(reused.statusCode).toBe(422);
      expect(reused.json()).toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" });

      expect((await ask("abc")).statusCode).toBe(400); // 8 karakterden kısa

      // anahtarsız tekrar her seferinde yeni soru açar (eski davranış)
      expect((await ask(null)).statusCode).toBe(201);
      expect(await created()).toHaveLength(2);
    } finally {
      const ids = (await created()).map(({ id }) => id);
      if (ids.length) await db.delete(questions).where(inArray(questions.id, ids));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers: owner });
    }
  });

  it("özet ucu: listedeki arşiv cevaplarının kaynaklı özeti; model yoksa ya da çekinirse 204 (ADR-039)", async () => {
    const generator = { model: "fake-llm", generate: async () => JSON.stringify({ cumleler: [{ metin: "İskelenin yanındaki çarşıya bak", kaynaklar: [1] }] }) };
    const ragApp = buildServer({ logger: false, auth: { db, baseURL, secret, demo: true, production: false }, rag: { generator } });
    const plainApp = buildServer({ logger: false, auth: { db, baseURL, secret, demo: true, production: false } });
    const questionId = newId();
    const answerId = newId();
    await db.insert(questions).values({ id: questionId, touristId: "efe", city: "istanbul", district: "kadikoy", text: "Kadıköy'de balık nerede yenir?", topic: "local_food", budget: "low", status: "answered" });
    await db.insert(answers).values({ id: answerId, questionId, localId: "mert", text: "İskelenin yanındaki çarşıya bak.", archived: true });
    try {
      const signIn = async (a: typeof app) => {
        const r = await a.inject({ method: "POST", url: "/api/auth/demo/sign-in", payload: { userId: "efe" } });
        const token = r.cookies.find(({ name }) => name.endsWith(".session_token"))!;
        return { cookie: `${token.name}=${encodeURIComponent(token.value)}`, origin: baseURL };
      };
      const payload = { question: "Kadıköy'de akşam balık yemek istiyorum", answerIds: [answerId] };
      const anonymous = await ragApp.inject({ method: "POST", url: "/api/answers/summary", payload });
      expect(anonymous.statusCode).toBe(401);

      const ok = await ragApp.inject({ method: "POST", url: "/api/answers/summary", headers: await signIn(ragApp), payload });
      expect(ok.statusCode).toBe(200);
      expect(ok.json()).toEqual({
        text: "İskelenin yanındaki çarşıya bak. [1]",
        sentences: [{ text: "İskelenin yanındaki çarşıya bak", sources: [answerId] }],
        sources: [answerId],
        model: "fake-llm",
      });

      const none = await plainApp.inject({ method: "POST", url: "/api/answers/summary", headers: await signIn(plainApp), payload });
      expect(none.statusCode).toBe(204);
    } finally {
      await db.delete(questions).where(eq(questions.id, questionId));
      await ragApp.close();
      await plainApp.close();
    }
  });

  it("requires a demo session and resets demo data without touching mixed-account databases", async () => {
    const state = "/api/dev/state";
    const config = "/api/dev/config";
    const reset = "/api/dev/reset";
    expect((await app.inject(state)).statusCode).toBe(401);
    expect((await app.inject({ method: "POST", url: reset })).statusCode).toBe(401);
    const headers = await signin("efe");
    const unrelatedId = newId();
    let questionId = "";
    try {
      const created = await app.inject({
        method: "POST", url: "/api/questions", headers,
        payload: { city: "istanbul", district: null, topic: "local_food", budget: "low", text: "Kadıköy'de nerede yemek yiyebilirim?" },
      });
      expect(created.statusCode).toBe(201);
      const { question, currentAssignment } = created.json<QuestionSummary>();
      questionId = question.id;
      const debug = await app.inject({ url: state, headers });
      expect(debug.statusCode).toBe(200);
      expect(debug.json()).toMatchObject({ offsetMs: 0, reassignAfterMinutes: 10 });
      expect((await app.inject({ url: "/api/dev/clock", headers })).json()).toEqual({ offsetMs: 0 });
      expect(debug.json().assignments).toContainEqual(expect.objectContaining({ id: currentAssignment?.id, status: "pending" }));
      expect((await app.inject({ method: "POST", url: config, headers, payload: { advanceMs: -1 } })).statusCode).toBe(400);
      expect((await app.inject({ method: "POST", url: config, headers, payload: { advanceMs: 1_000 } })).statusCode).toBe(503);
      expect((await app.inject({ method: "POST", url: config, headers, payload: { runScheduler: true } })).statusCode).toBe(204);

      await db.insert(users).values({ id: unrelatedId, email: `${unrelatedId}@test.invalid`, name: "Other account", homeCity: "ankara", color: "deniz" });
      expect((await app.inject({ method: "POST", url: config, headers, payload: { runScheduler: true } })).statusCode).toBe(403);
      expect((await app.inject({ method: "POST", url: reset, headers })).statusCode).toBe(403);
      expect(await db.select().from(questions).where(eq(questions.id, questionId))).toHaveLength(1);
      await db.delete(users).where(eq(users.id, unrelatedId));

      await app.inject({ method: "PATCH", url: "/api/me/settings", headers, payload: { name: "Efe Demo" } });
      const cleared = await app.inject({ method: "POST", url: reset, headers });
      expect(cleared.statusCode).toBe(204);
      expect(cleared.body).toBe("");
      expect((await app.inject({ url: state, headers })).json().assignments).toEqual([]);
      expect((await app.inject({ url: "/api/me/session", headers })).json()).toMatchObject({ user: { id: "efe", name: "Efe Genç" } });
    } finally {
      if (questionId) await db.delete(questions).where(eq(questions.id, questionId));
      await db.delete(users).where(eq(users.id, unrelatedId));
      await app.inject({ method: "POST", url: "/api/auth/sign-out", headers });
    }
  });
});
