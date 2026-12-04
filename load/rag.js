// k6 yük testi: RAG yolu (ADR-039). Her turist oturumu soruyu yazarken 3 kez benzer cevap arar (12 karakter, 20 karakter,
// tam metin), sonra listedeki cevapların özetini ister. Sorular bench/rag/queries.json'dan.
// Çalıştırma (repo kökünden; api OLLAMA_URL + REDIS_URL ile açık, arşiv indekslenmiş, demo kullanıcıları var):
//   docker run --rm --network host -v "$PWD:/repo" -e BASE_URL=http://127.0.0.1:4101 grafana/k6 run /repo/load/rag.js
// Ortam: BASE_URL, RATE (saniyede oturum, varsayılan 2), DURATION (varsayılan 60s)
import { check } from "k6";
import http from "k6/http";
import { Counter, Trend } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://127.0.0.1:4101";
const queries = JSON.parse(open("../bench/rag/queries.json")).map((q) => q.query);

const similarMs = new Trend("benzer_ms", true);
const summaryMs = new Trend("ozet_ms", true);
const shown = new Counter("ozet_gosterildi");
const empty = new Counter("ozet_yok");
const fallback = new Counter("tam_metne_dustu");

export const options = {
  scenarios: {
    sessions: {
      executor: "constant-arrival-rate",
      rate: Number(__ENV.RATE || 2),
      timeUnit: "1s",
      duration: __ENV.DURATION || "60s",
      preAllocatedVUs: 20,
      maxVUs: 100,
    },
  },
  thresholds: { http_req_failed: ["rate<0.01"] },
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
};

export function setup() {
  const res = http.post(`${BASE}/api/auth/demo/sign-in`, JSON.stringify({ userId: "efe" }), {
    headers: { "Content-Type": "application/json", Origin: BASE },
  });
  const name = Object.keys(res.cookies).find((n) => n.endsWith("session_token"));
  if (res.status !== 200 || !name) throw new Error(`giriş yapılamadı: ${res.status}`);
  return { cookie: `${name}=${res.cookies[name][0].value}` };
}

export default function ({ cookie }) {
  const headers = { "Content-Type": "application/json", Origin: BASE, Cookie: cookie };
  const q = queries[Math.floor(Math.random() * queries.length)];
  let items = [];
  for (const text of [q.slice(0, 12), q.slice(0, 20), q]) {
    const r = http.get(`${BASE}/api/questions/similar?city=istanbul&text=${encodeURIComponent(text)}`, { headers, tags: { name: "benzer" } });
    check(r, { "benzer 200": (x) => x.status === 200 });
    similarMs.add(r.timings.duration);
    if (r.status === 200) {
      const body = r.json();
      items = body.items;
      if (items.length && items[0].similarity === null) fallback.add(1);
    }
  }
  if (!items.length || q.length < 10) return;
  const s = http.post(`${BASE}/api/answers/summary`, JSON.stringify({ question: q, answerIds: items.map((i) => i.answer.id) }), {
    headers,
    tags: { name: "ozet" },
  });
  check(s, { "özet 200/204": (x) => x.status === 200 || x.status === 204 });
  summaryMs.add(s.timings.duration);
  if (s.status === 200) shown.add(1);
  else empty.add(1);
}
