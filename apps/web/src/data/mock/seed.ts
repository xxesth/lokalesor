import { buildDemoSeed } from "@lokale/domain";
import type { MockState } from "./store";

// Seed i?eri?i de?i?ince taray?c?daki eski demo verisini yenile.
export const SEED_VERSION = 5;

export function buildSeed(now: number): Omit<MockState, "offsetMs" | "reassignAfterMinutes" | "seq" | "rev" | "lastChannels" | "seedVersion"> {
  return { ...buildDemoSeed(now), notifications: [], reports: [], blocks: [] };
}
