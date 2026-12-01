import { IDEMPOTENCY_HEADER, RepoError } from "@lokale/contracts";
import { afterEach, expect, it, vi } from "vitest";
import { httpRepository } from "./http-repository";

afterEach(() => vi.unstubAllGlobals());

it("reuses the request and idempotency key after a lost response, but assigns a new key to the next operation", async () => {
  const fetch = vi.fn()
    .mockRejectedValueOnce(new TypeError("connection lost"))
    .mockImplementation(async () => Response.json({ question: { id: "question" } }, { status: 201 }));
  vi.stubGlobal("fetch", fetch);
  const question = { city: "istanbul", district: null, text: "Nerede yemek yiyebilirim?", topic: "local_food", budget: "low" } as const;
  await httpRepository.askQuestion(question);
  await httpRepository.askQuestion(question);
  expect(fetch).toHaveBeenCalledTimes(3);
  const [url, original] = fetch.mock.calls[0]!;
  expect(url).toBe("/api/questions");
  expect(original).toMatchObject({
    method: "POST", credentials: "same-origin", body: JSON.stringify(question),
    headers: { [IDEMPOTENCY_HEADER]: expect.stringMatching(/^[\da-f-]{36}$/i) },
  });
  expect(fetch.mock.calls[1]).toEqual(fetch.mock.calls[0]);
  expect(fetch.mock.calls[2]?.[1].headers[IDEMPOTENCY_HEADER]).not.toBe(original.headers[IDEMPOTENCY_HEADER]);
});

it("encodes paths and filters and preserves server errors without retrying rejected operations", async () => {
  const similar = { items: [], duplicate: null };
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json(similar))
    .mockResolvedValueOnce(Response.json({ code: "ALREADY_RATED", message: "Bu cevabı zaten değerlendirdin." }, { status: 409 }));
  vi.stubGlobal("fetch", fetch);
  await expect(httpRepository.findSimilarAnswers({ city: "istanbul", text: "Kadıköy & Moda" })).resolves.toEqual(similar);
  await expect(httpRepository.rateAnswer({ answerId: "id/with slash", useful: true, upToDate: null, trustworthy: null }))
    .rejects.toEqual(new RepoError("ALREADY_RATED", "Bu cevabı zaten değerlendirdin."));
  expect(fetch.mock.calls).toHaveLength(2);
  expect(fetch.mock.calls[0]).toEqual([
    "/api/questions/similar?city=istanbul&text=Kad%C4%B1k%C3%B6y+%26+Moda",
    { method: "GET", credentials: "same-origin" },
  ]);
  expect(fetch.mock.calls[1]?.[0]).toBe("/api/answers/id%2Fwith%20slash/rating");
  expect(JSON.parse(fetch.mock.calls[1]?.[1].body)).toEqual({ useful: true, upToDate: null, trustworthy: null });
});

it("returns a sourced summary and maps a missing summary to null", async () => {
  const input = { question: "Kadıköy'de nerede yemek yenir?", answerIds: ["answer"] };
  const summary = {
    text: "İskeleye git. [1]", sentences: [{ text: "İskeleye git", sources: ["answer"] }],
    sources: ["answer"], model: "test-model",
  };
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json(summary))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetch);

  await expect(httpRepository.summarizeAnswers(input)).resolves.toEqual(summary);
  await expect(httpRepository.summarizeAnswers(input)).resolves.toBeNull();
  expect(fetch).toHaveBeenCalledWith("/api/answers/summary", expect.objectContaining({
    method: "POST",
    body: JSON.stringify(input),
    headers: { "Content-Type": "application/json", [IDEMPOTENCY_HEADER]: expect.any(String) },
  }));
});

it("lets the browser set the multipart boundary and does not automatically resubmit an avatar", async () => {
  const fetch = vi.fn().mockRejectedValue(new TypeError("connection lost"));
  vi.stubGlobal("fetch", fetch);
  const file = new File(["image"], "avatar.png", { type: "image/png" });
  await expect(httpRepository.uploadAvatar(file)).rejects.toThrow("Sunucuya ulaşılamadı.");
  expect(fetch).toHaveBeenCalledTimes(1);
  const [url, request] = fetch.mock.calls[0]!;
  expect(url).toBe("/api/me/avatar");
  expect(request.body.get("file")).toEqual(file);
  expect(request.headers).toEqual({ [IDEMPOTENCY_HEADER]: expect.any(String) });
});
