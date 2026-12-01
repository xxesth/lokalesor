/* eslint-disable no-console -- komut satırı aracı, sonuçları konsola yazar */
// SSE yük testi (k6'da yerleşik SSE yok): N bağlantı açar, Redis'e olay yayınlar, iletim oranını ve gecikmeyi ölçer.
// Her bağlantı question:q{i % 100} ve inbox:u{i} dinler. Her turda 100 soru kanalına birer olay → tur başına N iletim.
//
// Çalıştırma (realtime ve Redis açık):
//   REALTIME_URL=http://127.0.0.1:4001 REDIS_URL=redis://127.0.0.1:6379 REALTIME_TOKEN_SECRET=… \
//   CONNECTIONS=1000 ROUNDS=20 pnpm --filter @lokale/realtime exec tsx scripts/sse-load.ts
import http from "node:http";
import { redisChannel, type Channel } from "@lokale/contracts";
import { Redis } from "ioredis";
import { SignJWT } from "jose";

const URL_BASE = process.env.REALTIME_URL ?? "http://127.0.0.1:4001";
const N = Number(process.env.CONNECTIONS ?? 1000);
const ROUNDS = Number(process.env.ROUNDS ?? 20);
const QUESTIONS = 100;
const key = new TextEncoder().encode(process.env.REALTIME_TOKEN_SECRET ?? "");
const redis = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6379");
const agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });

const latencies: number[] = [];
let delivered = 0;
const requests: http.ClientRequest[] = [];

async function token(sub: string) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({}).setProtectedHeader({ alg: "HS256" }).setSubject(sub).setIssuedAt(now).setExpirationTime(now + 300).sign(key);
}

function open(i: number, tok: string): Promise<void> {
  const channels = `question:q${i % QUESTIONS},inbox:u${i}`;
  return new Promise((resolve, reject) => {
    const req = http.get(`${URL_BASE}/events?token=${tok}&channels=${channels}`, { agent }, (res) => {
      if (res.statusCode !== 200) return reject(new Error(`bağlantı ${i}: ${res.statusCode}`));
      let buf = "";
      res.setEncoding("utf8");
      res.on("data", (chunk: string) => {
        if (buf === "" && chunk.startsWith("retry:")) resolve();
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf("\n\n")) >= 0) {
          const block = buf.slice(0, idx);
          buf = buf.slice(idx + 2);
          const data = block.split("\n").find((l) => l.startsWith("data: "));
          if (!data) continue;
          const e = JSON.parse(data.slice(6)) as { at: number };
          latencies.push(Date.now() - e.at);
          delivered++;
        }
      });
    });
    req.on("error", reject);
    requests.push(req);
  });
}

const pct = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))] ?? NaN;

const t0 = Date.now();
const tokens = await Promise.all(Array.from({ length: N }, (_, i) => token(`u${i}`)));
// 100'lük gruplar hâlinde aç (gerçekte kullanıcılar aynı milisaniyede bağlanmaz)
for (let i = 0; i < N; i += 100) await Promise.all(tokens.slice(i, i + 100).map((tok, j) => open(i + j, tok)));
const connectMs = Date.now() - t0;
const health = (await (await fetch(`${URL_BASE}/healthz`)).json()) as { connections: number };
console.log(`bağlantı: ${N} açıldı (${connectMs} ms), realtime'a göre ${health.connections}`);

for (let r = 0; r < ROUNDS; r++) {
  const p = redis.pipeline();
  const at = Date.now();
  for (let q = 0; q < QUESTIONS; q++) {
    const ch = `question:q${q}` as Channel;
    p.publish(redisChannel(ch), JSON.stringify({ channel: ch, type: "changed", at }));
  }
  await p.exec();
  await new Promise((res) => setTimeout(res, 200));
}
await new Promise((res) => setTimeout(res, 1000));

const expected = N * ROUNDS;
latencies.sort((a, b) => a - b);
console.log(`iletim: ${delivered}/${expected} (%${((100 * delivered) / expected).toFixed(2)})`);
console.log(`gecikme (yayın → istemci): p50=${pct(latencies, 50)} ms, p95=${pct(latencies, 95)} ms, p99=${pct(latencies, 99)} ms, max=${latencies.at(-1)} ms`);

for (const req of requests) req.destroy();
redis.disconnect();
agent.destroy();
