export interface MatchWeights {
  topic: number;
  district: number;
  speed: number;
}

/** Anlamsal arama eşikleri (ADR-039). Değerler bench/rag benchmark'ından (docs/rapor/rag.md). */
export interface RagConfig {
  /** "Benzer cevaplar" listesinde gösterilecek en düşük benzerlik (soru + cevap vektörü) */
  listMinSimilarity: number;
  /** "Bu soru daha önce soruldu" uyarısı için en düşük benzerlik (soru vektörü) */
  duplicateMinSimilarity: number;
  /** listede en fazla kaç cevap */
  listLimit: number;
}

export interface Config {
  /** T: atama süresi (dk) */
  reassignAfterMinutes: number;
  /** aşılırsa soru açık havuza düşer */
  maxAttempts: number;
  defaultDailyLimit: number;
  statsWindowDays: number;
  responseRateWindowHours: number;
  /** son bu kadar ms → nar */
  urgentThresholdMs: number;
  matchWeights: MatchWeights;
  rag: RagConfig;
}

export const DEFAULT_CONFIG: Config = {
  reassignAfterMinutes: 30,
  maxAttempts: 3,
  defaultDailyLimit: 2,
  statsWindowDays: 30,
  responseRateWindowHours: 24,
  urgentThresholdMs: 60_000,
  matchWeights: { topic: 3, district: 2, speed: 1 },
  rag: { listMinSimilarity: 0.6, duplicateMinSimilarity: 0.8, listLimit: 3 },
};

/** Demo: T = 3 dk (ADR-015). */
export const DEMO_CONFIG: Config = { ...DEFAULT_CONFIG, reassignAfterMinutes: 3 };

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
