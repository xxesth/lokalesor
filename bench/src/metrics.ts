// Getirme ve eşik metrikleri (saf fonksiyonlar, test edilir).
// Tanımlar: Manning, Raghavan, Schütze, "Introduction to Information Retrieval" (2008), bölüm 8.

/** İlk k sonuçta en az bir ilgili var mı (1/0). */
export const hitAt = (ranked: string[], relevant: Set<string>, k: number) => (ranked.slice(0, k).some((id) => relevant.has(id)) ? 1 : 0);

/** İlk k sonuçtaki ilgili oranı (k'ya bölünür). */
export const precisionAt = (ranked: string[], relevant: Set<string>, k: number) => ranked.slice(0, k).filter((id) => relevant.has(id)).length / k;

/** İlgililerin kaçı ilk k'da. */
export const recallAt = (ranked: string[], relevant: Set<string>, k: number) =>
  relevant.size ? ranked.slice(0, k).filter((id) => relevant.has(id)).length / relevant.size : 0;

/** İlk ilgili sonucun sırasının tersi (yoksa 0), ilk k içinde. */
export function reciprocalRank(ranked: string[], relevant: Set<string>, k = 10): number {
  const i = ranked.slice(0, k).findIndex((id) => relevant.has(id));
  return i < 0 ? 0 : 1 / (i + 1);
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export function percentile(xs: number[], p: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!;
}

export interface Prf {
  precision: number;
  recall: number;
  f1: number;
}

export function prf(tp: number, fp: number, fn: number): Prf {
  const precision = tp + fp ? tp / (tp + fp) : 1;
  const recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { precision, recall, f1 };
}
