// k6 yük testi: eşzamanlı soru sorma + kapasite yarışı (gerçek api, Postgres, Redis).
// Her döngü: turist soru sorar (atama transaction'ı: aday sıralama + SKIP LOCKED kilit), sonra sorusunu açar.
// 1000 lokalin günlük kapasitesi test sırasında dolar: sonraki sorular açık havuza düşer. Doğruluk load/check.sql ile.
//
// Çalıştırma (api :4000'de, LOKALE_DEMO_AUTH=true, load/seed.sql yüklü):
//   docker run --rm -i --network host -e BASE_URL=http://127.0.0.1:4000 grafana/k6 run - < load/ask.js
// Ortam: BASE_URL, PEAK_RPS (varsayılan 200), HOLD (varsayılan 60s)
import { check } from "k6";
import http from "k6/http";
import { Counter } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://127.0.0.1:4000";
const PEAK = Number(__ENV.PEAK_RPS || 200);
const HOLD = __ENV.HOLD || "60s";

// İstanbul dışındaki demo kullanıcıları turist olarak soru sorar.
const ASKERS = ["efe", "uzay", "gulcin", "fatih", "okkes", "taylan", "muhammed"];
const DISTRICTS = ["kadikoy", "moda", "besiktas", "beyoglu", "uskudar", "sariyer", "fatih", "sisli", "bakirkoy", "atasehir"];
const TOPICS = ["local_food", "nightlife", "route", "hidden_gem", "safe_places", "budget"];
const BUDGETS = ["low", "mid", "high"];

const assigned = new Counter("soru_atandi");
const pooled = new Counter("soru_havuza_dustu");

export const options = {
  scenarios: {
    ask: {
      executor: "ramping-arrival-rate",
      startRate: 10,
      timeUnit: "1s",
      preAllocatedVUs: 100,
      maxVUs: 500,
      stages: [
        { target: PEAK / 4, duration: "20s" },
        { target: PEAK, duration: "20s" },
        { target: PEAK, duration: HOLD },
        { target: 0, duration: "10s" },
      ],
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:soru_sor}": ["p(95)<300", "p(99)<800"],
    "http_req_duration{name:soru_ac}": ["p(95)<200"],
    dropped_iterations: ["count<100"],
  },
  summaryTrendStats: ["avg", "med", "p(95)", "p(99)", "max"],
};

// Her turist bir kez giriş yapar; oturum çerezi VU'lara dağıtılır.
export function setup() {
  const cookies = {};
  for (const userId of ASKERS) {
    const res = http.post(`${BASE}/api/auth/demo/sign-in`, JSON.stringify({ userId }), {
      // Tarayıcı gibi Origin gönder: Better Auth ve api çerezli POST'ta kaynağı denetler (CSRF).
      headers: { "Content-Type": "application/json", Origin: BASE },
      jar: new http.CookieJar(),
    });
    const name = Object.keys(res.cookies).find((n) => n.endsWith("session_token"));
    if (res.status !== 200 || !name) throw new Error(`${userId} giriş yapamadı: ${res.status} ${res.body}`);
    cookies[userId] = `${name}=${res.cookies[name][0].value}`;
  }
  return cookies;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export default function (cookies) {
  const asker = pick(ASKERS);
  const headers = { "Content-Type": "application/json", Origin: BASE, Cookie: cookies[asker] };
  const body = {
    city: "istanbul",
    district: pick(DISTRICTS),
    text: `Yük testi sorusu ${__VU}-${__ITER}: ${pick(DISTRICTS)} civarında ne önerirsin?`,
    topic: pick(TOPICS),
    budget: pick(BUDGETS),
  };
  const res = http.post(`${BASE}/api/questions`, JSON.stringify(body), { headers, tags: { name: "soru_sor" } });
  if (!check(res, { "soru kaydedildi (201)": (r) => r.status === 201 })) return;

  const summary = res.json();
  if (summary.question.status === "open_pool") pooled.add(1);
  else assigned.add(1);

  const thread = http.get(`${BASE}/api/questions/${summary.question.id}`, { headers, tags: { name: "soru_ac" } });
  check(thread, { "soru açıldı (200)": (r) => r.status === 200 });
}
