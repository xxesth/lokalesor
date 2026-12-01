import { IDEMPOTENCY_HEADER, RepoError } from "@lokale/contracts";
import { afterEach, describe, expect, it, vi } from "vitest";
import { httpAuth } from "./http-auth";

afterEach(() => vi.unstubAllGlobals());

describe("HTTP auth adapter", () => {
  it("uses same-origin credentials for session requests and preserves a signed-out response", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(null));
    vi.stubGlobal("fetch", fetch);

    await expect(httpAuth.getSession()).resolves.toBeNull();
    expect(fetch).toHaveBeenCalledWith("/api/me/session", { method: "GET", credentials: "same-origin" });
  });

  it("sends only the preference being changed", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({}));
    vi.stubGlobal("fetch", fetch);

    await httpAuth.setCurrentCity("izmir");
    await httpAuth.setRoleOverride(null);
    expect(fetch.mock.calls).toEqual([
      ["/api/me/session", {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json", [IDEMPOTENCY_HEADER]: expect.any(String) },
        body: '{"currentCity":"izmir"}',
      }],
      ["/api/me/session", {
        method: "PATCH", credentials: "same-origin",
        headers: { "Content-Type": "application/json", [IDEMPOTENCY_HEADER]: expect.any(String) },
        body: '{"roleOverride":null}',
      }],
    ]);
  });

  it("signs in with the demo user ID and accepts sign-out without a response body", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ user: { id: "efe" } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);

    await expect(httpAuth.signInAsDemoUser("efe")).resolves.toMatchObject({ user: { id: "efe" } });
    await expect(httpAuth.signOut()).resolves.toBeUndefined();
    expect(fetch).toHaveBeenNthCalledWith(1, "/api/auth/demo/sign-in", expect.objectContaining({
      method: "POST", credentials: "same-origin", body: '{"userId":"efe"}',
    }));
    expect(fetch).toHaveBeenNthCalledWith(2, "/api/auth/sign-out", {
      method: "POST", credentials: "same-origin", headers: { [IDEMPOTENCY_HEADER]: expect.any(String) },
    });
  });

  it("maps known API errors and handles a non-JSON proxy response", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ code: "NOT_FOUND", message: "Kullanıcı bulunamadı." }, { status: 404 }))
      .mockResolvedValueOnce(new Response("Bad Gateway", { status: 502 }));
    vi.stubGlobal("fetch", fetch);

    await expect(httpAuth.signInAsDemoUser("missing")).rejects.toEqual(new RepoError("NOT_FOUND", "Kullanıcı bulunamadı."));
    await expect(httpAuth.getSession()).rejects.toThrow("İstek başarısız oldu (HTTP 502).");
  });
});
