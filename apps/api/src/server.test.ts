import { RepoError } from "@lokale/contracts";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { buildServer } from "@/server";

describe("API server", () => {
  let app: ReturnType<typeof buildServer>;

  beforeEach(() => {
    app = buildServer({ logger: false });
  });

  afterEach(async () => {
    await app.close();
  });

  it("serves the health check and OpenAPI document", async () => {
    const health = await app.inject("/api/health");
    expect(health.statusCode).toBe(200);
    expect(health.json()).toEqual({ status: "ok" });

    const docs = await app.inject("/api/docs/");
    expect(docs.statusCode).toBe(200);
    expect(docs.headers["content-type"]).toContain("text/html");

    const spec = await app.inject("/api/docs/json");
    expect(spec.statusCode).toBe(200);
    expect(spec.json()).toMatchObject({
      openapi: "3.1.0",
      paths: { "/api/health": { get: { responses: { 200: expect.any(Object) } } } },
    });
  });

  it("returns NOT_FOUND for an unknown route", async () => {
    const response = await app.inject("/api/missing");
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ code: "NOT_FOUND", message: "İstenen API adresi bulunamadı." });
  });

  it("preserves the RepoError code and message", async () => {
    app.get("/test/closed", async () => {
      throw new RepoError("QUESTION_CLOSED", "The question is closed.");
    });

    const response = await app.inject("/test/closed");
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ code: "QUESTION_CLOSED", message: "The question is closed." });
  });

  it("rejects an invalid request body before running the handler", async () => {
    app.post("/test/echo", {
      schema: { body: z.object({ text: z.string().min(1) }) },
    }, async (request) => ({ text: request.body.text }));

    const valid = await app.inject({ method: "POST", url: "/test/echo", payload: { text: "Hello" } });
    expect(valid.statusCode).toBe(200);
    expect(valid.json()).toEqual({ text: "Hello" });

    const invalid = await app.inject({ method: "POST", url: "/test/echo", payload: { text: 42 } });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json()).toEqual({ code: "VALIDATION", message: "Gönderdiğin bilgiler geçersiz." });
  });

  it("returns HTTP 415 for an unsupported content type", async () => {
    app.post("/test/input", async () => "ok");

    const response = await app.inject({
      method: "POST",
      url: "/test/input",
      headers: { "content-type": "application/xml" },
      payload: "<input />",
    });
    expect(response.statusCode).toBe(415);
    expect(response.json()).toEqual({ code: "INVALID_REQUEST", message: "İsteğin işlenemedi." });
  });

  it("omits internal error details from the response", async () => {
    app.get("/test/failure", async () => {
      throw new Error("Database connection details");
    });

    const response = await app.inject("/test/failure");
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      message: "Beklenmedik bir hata oluştu.",
    });
  });
});
