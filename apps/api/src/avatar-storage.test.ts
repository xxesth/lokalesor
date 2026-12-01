import { createServer } from "node:http";
import { expect, it } from "vitest";
import { createAvatarStorage } from "@/avatar-storage";

it("stores and deletes only the user's avatar objects using signed S3 requests", async () => {
  const requests: { method?: string; url?: string; authorization?: string; body: Buffer }[] = [];
  const server = createServer(async (request, reply) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    requests.push({
      method: request.method, url: request.url, authorization: request.headers.authorization,
      body: Buffer.concat(chunks),
    });
    reply.writeHead(request.method === "PUT" ? 200 : 204).end();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as { port: number };
  const storage = createAvatarStorage({
    S3_ENDPOINT: `http://127.0.0.1:${port}`, S3_REGION: "us-east-1", S3_BUCKET: "lokale-avatars",
    S3_ACCESS_KEY_ID: "test-avatar-key", S3_SECRET_ACCESS_KEY: "test-avatar-secret",
    S3_FORCE_PATH_STYLE: "true", AVATAR_PUBLIC_BASE_URL: "https://assets.test/lokale-avatars/",
  })!;

  try {
    const image = Buffer.from("webp body");
    const url = await storage.put("mert", image);
    expect(url).toMatch(/^https:\/\/assets\.test\/lokale-avatars\/avatars\/mert\/[\da-f-]+\.webp$/);
    const objectPath = new URL(url).pathname;
    await storage.remove("efe", url);
    await storage.remove("mert", "https://another.test" + objectPath);
    await storage.remove("mert", url);

    expect(requests).toEqual([
      { method: "PUT", url: expect.stringContaining(objectPath), authorization: expect.stringMatching(/^AWS4-HMAC-SHA256 /), body: image },
      { method: "DELETE", url: expect.stringContaining(objectPath), authorization: expect.stringMatching(/^AWS4-HMAC-SHA256 /), body: Buffer.alloc(0) },
    ]);
  } finally {
    storage.close();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
