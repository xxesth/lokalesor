// Benzer soru bulma: mock için basit kelime eşleşmesi (Faz 2'de Postgres full-text search).

const STOPWORDS = new Set([
  "bir", "ve", "ile", "için", "bu", "şu", "o", "da", "de", "mi", "mı", "mu", "mü", "ne", "nerede", "nereye",
  "hangi", "en", "çok", "gibi", "ama", "ya", "veya", "ki", "var", "yok", "olan", "olarak", "daha", "her",
  "yer", "yeri", "yerde", "bana", "benim", "sen", "ben", "biz",
]);

/** Türkçe küçük harf, noktalama ve kesme işaretinden sonrasını at, kısa ve yaygın kelimeleri çıkar, 5 harfe kırp (kaba kök). */
export function tokenize(text: string): Set<string> {
  const words = text
    .toLocaleLowerCase("tr")
    .replace(/['’][a-zçğıöşü]*/g, "")
    .split(/[^a-zçğıöşü0-9]+/u)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w))
    .map((w) => w.slice(0, 5));
  return new Set(words);
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Puanlı benzerlik (mock'un benzer cevaplar ve yinelenen soru uyarısı için). */
export function scoreSimilar<T>(text: string, entries: T[], getText: (e: T) => string, limit: number, minScore = 0.12): { entry: T; score: number }[] {
  const q = tokenize(text);
  if (q.size < 2) return [];
  return entries
    .map((entry) => ({ entry, score: jaccard(q, tokenize(getText(entry))) }))
    .filter((x) => x.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export function findSimilar<T>(text: string, entries: T[], getText: (e: T) => string, limit: number, minScore = 0.12): T[] {
  return scoreSimilar(text, entries, getText, limit, minScore).map((x) => x.entry);
}

/** Mock'ta kelime örtüşmesiyle "aynı soru" sayılan eşik (gerçek arka uçta anlamsal benzerlik, ADR-039). */
export const MOCK_DUPLICATE_SCORE = 0.5;
