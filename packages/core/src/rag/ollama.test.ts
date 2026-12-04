// Ollama havuzu: sırayla dağıtma ve hata verenin atlanması (gerçek HTTP, sahte Ollama sunucuları).
import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ollamaEmbeddings, ollamaPool } from "./ollama";

function fakeOllama(name: string, status = 200) {
  const hits: string[] = [];
  const server = http.createServer((req, res) => {
    hits.push(req.url ?? "");
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(status === 200 ? JSON.stringify({ embeddings: [[name === "a" ? 1 : 2]] }) : "{}");
  });
  return { server, hits, url: () => `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

describe("ollamaPool", () => {
  const a = fakeOllama("a");
  const b = fakeOllama("b");
  const down = fakeOllama("down", 500);
  beforeAll(async () => {
    for (const s of [a, b, down]) await new Promise<void>((r) => s.server.listen(0, "127.0.0.1", r));
  });
  afterAll(() => [a, b, down].forEach((s) => s.server.close()));

  it("virgülle ayrılmış adresleri sırayla kullanır", async () => {
    const e = ollamaEmbeddings({ baseUrl: `${a.url()}, ${b.url()}`, model: "m" });
    const got = [];
    for (let i = 0; i < 4; i++) got.push((await e.embed(["x"]))[0]![0]);
    expect(got).toEqual([1, 2, 1, 2]);
  });

  it("hata veren kopyayı atlar; hepsi hata verirse fırlatır", async () => {
    const e = ollamaEmbeddings({ baseUrl: `${down.url()},${a.url()}`, model: "m" });
    expect((await e.embed(["x"]))[0]).toEqual([1]);
    expect((await e.embed(["x"]))[0]).toEqual([1]); // sıradaki: a; sonra down denenmez bile
    await expect(ollamaPool(`${down.url()},http://127.0.0.1:1`).post("/api/embed", {}, 500)).rejects.toThrow();
  });

  it("boş adres listesi hata verir", () => {
    expect(() => ollamaPool(" , ")).toThrow("OLLAMA_URL boş.");
  });
});
