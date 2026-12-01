import { IDEMPOTENCY_HEADER, IDEMPOTENCY_REPLAYED_HEADER, ROUTES, type QuestionSummary, type QuestionThread, type User } from "@lokale/contracts";
import { expect, test as base, type Page } from "@playwright/test";
import { ask, login, openFromNotification, visible } from "./helpers";

const realtime = process.env.E2E_HTTP_REALTIME === "1";
const updateTimeout = realtime ? 10_000 : 40_000;
const touristName = "Efe Genç";

const test = base.extend<{ tourist: Page; local: Page }>({
  tourist: async ({ page }, provide) => {
    await login(page, touristName);
    const reset = await page.request.post("/api/dev/reset");
    expect(reset.status(), "Test API'si demo veritabanını sıfırlayabilmeli.").toBe(204);
    await provide(page);
  },
  local: async ({ browser, baseURL }, provide) => {
    const context = await browser.newContext({ baseURL });
    try {
      await provide(await context.newPage());
    } finally {
      await context.close();
    }
  },
});

function waitForQuestionStream(page: Page) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === "/events"
      && (url.searchParams.get("channels")?.split(",").some((channel) => channel.startsWith("question:")) ?? false)
      && response.status() === 200
      && (response.headers()["content-type"] ?? "").startsWith("text/event-stream");
  });
}

async function trackQuestionEvents(page: Page) {
  const session = await page.context().newCDPSession(page);
  const channels: string[] = [];
  session.on("Network.eventSourceMessageReceived", ({ eventName, data }) => {
    if (eventName === "changed") {
      const event = JSON.parse(data) as { channel: string };
      channels.push(event.channel);
    }
  });
  await session.send("Network.enable");
  return channels;
}

async function submitAnswer(page: Page, text: string, path: string) {
  await visible(page.locator("#answer-text")).fill(text);
  const sending = page.waitForResponse((response) => new URL(response.url()).pathname === path && response.request().method() === "POST");
  await visible(page.getByRole("button", { name: "Gönder", exact: true })).click();
  const response = await sending;
  expect(response.request().headers()[IDEMPOTENCY_HEADER.toLowerCase()]).toBeTruthy();
  expect(response.status()).toBe(201);
}

test("bağlantı kopunca soru bir kez yazılır, lokal cevaplar ve turist değerlendirir", async ({ tourist, local }) => {
  const realtimeEvents = realtime ? await trackQuestionEvents(tourist) : undefined;
  let originalKey: string | undefined;
  await tourist.route(`**${ROUTES.askQuestion.path}`, async (route) => {
    originalKey = route.request().headers()[IDEMPOTENCY_HEADER.toLowerCase()];
    const first = await route.fetch();
    expect(first.status()).toBe(201);
    await route.abort("connectionreset");
  }, { times: 1 });
  const replaying = tourist.waitForResponse((response) =>
    new URL(response.url()).pathname === ROUTES.askQuestion.path && response.request().method() === "POST");
  const streaming = realtime ? waitForQuestionStream(tourist) : undefined;
  const { localName } = await ask(tourist);
  const replay = await replaying;
  const created = await replay.json() as QuestionSummary;
  expect(originalKey).toBeTruthy();
  expect(replay.request().headers()[IDEMPOTENCY_HEADER.toLowerCase()]).toBe(originalKey);
  expect(replay.headers()[IDEMPOTENCY_REPLAYED_HEADER.toLowerCase()]).toBe("true");
  const mine = await tourist.request.get(ROUTES.listMyQuestions.path);
  expect((await mine.json() as QuestionSummary[]).filter(({ question }) => question.text === created.question.text)
    .map(({ question }) => question.id)).toEqual([created.question.id]);
  await streaming;

  await login(local, localName);
  await openFromNotification(local);
  const answer = "İskeleye yakın esnaf lokantalarında uygun fiyatlı ev yemekleri bulabilirsin.";
  await submitAnswer(local, answer, ROUTES.submitAnswer.path);
  if (realtimeEvents) await expect.poll(() => realtimeEvents).toContain(`question:${created.question.id}`);
  await expect(tourist.getByText(answer, { exact: true })).toBeVisible({ timeout: updateTimeout });
  await tourist.getByRole("button", { name: "Faydalı mı? evet" }).click();
  await tourist.getByRole("button", { name: "Gönder", exact: true }).click();
  await expect(tourist.getByRole("heading", { name: "Teşekkürler!" })).toBeVisible();
  await local.goto("/bildirimler");
  await expect(local.getByText("Efe Genç cevabını faydalı buldu.")).toBeVisible();
});

const realtimeTest = realtime ? test : test.skip;
realtimeTest("süre doldukça soru yeniden atanır, sonra açık havuzdan cevaplanır", async ({ tourist, local }) => {
  const realtimeEvents = await trackQuestionEvents(tourist);
  const config = (data: object) => tourist.request.post("/api/dev/config", { data });
  expect((await config({ reassignAfterMinutes: 1 })).status(), "Demo saati için Redis açık olmalı.").toBe(204);
  const streaming = waitForQuestionStream(tourist);
  const asked = await ask(tourist);
  await streaming;
  const questionId = new URL(asked.url).pathname.split("/").at(-1)!;
  const threadPath = ROUTES.getQuestionThread.path.replace(":id", questionId);
  const readThread = async (): Promise<QuestionThread> => {
    const response = await tourist.request.get(threadPath);
    expect(response.status()).toBe(200);
    return response.json();
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    expect((await config({ advanceMs: 60_001 })).status()).toBe(204);
    const thread = await readThread();
    expect(thread.assignments.filter(({ status }) => status === "expired")).toHaveLength(attempt);
    if (attempt < 3) expect(thread.currentAssignment?.attempt).toBe(attempt + 1);
  }
  await expect(visible(tourist.getByText("Açık havuz", { exact: true }))).toBeVisible({ timeout: updateTimeout });

  const thread = await readThread();
  expect(thread.question.status).toBe("open_pool");
  expect(thread.currentAssignment).toBeNull();
  const attempted = new Set(thread.assignments.map(({ localId }) => localId));
  const profiles = await tourist.request.get("/api/auth/demo/users");
  const available = (await profiles.json() as User[]).find(({ id, homeCity }) =>
    id !== thread.question.touristId && homeCity === thread.question.city && !attempted.has(id));
  expect(available).toBeDefined();
  await login(local, available!.name);
  await local.goto("/lokal/gelen-kutusu");
  await visible(local.getByRole("button", { name: "Efe Genç sorusunu cevapla" })).click();
  const answer = "Moda İskelesi civarındaki küçük lokantalarda hesaplı seçenekler var.";
  const changes = () => realtimeEvents.filter((channel) => channel === `question:${questionId}`).length;
  const beforeAnswer = changes();
  await submitAnswer(local, answer, ROUTES.answerFromPool.path.replace(":questionId", questionId));
  await expect.poll(changes).toBeGreaterThan(beforeAnswer);
  await expect(tourist.getByText(answer, { exact: true })).toBeVisible({ timeout: updateTimeout });
});
