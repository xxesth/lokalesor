// Tekrarlayan bakım işleri tek kuyrukta, iş adına göre ayrılır.
// refresh-stats (local_stats materialized view) Fatih'in görünümü gelince buraya eklenecek.
import type { CoreContext } from "@lokale/core";
import type { Job } from "bullmq";
import { sweepExpiredJob } from "./sweep-expired";

export const MAINTENANCE_JOBS = {
  sweepExpired: { name: "sweep-expired", everyMs: 60_000 },
} as const;

export function maintenance(ctx: CoreContext) {
  const sweep = sweepExpiredJob(ctx);
  return async (job: Job): Promise<unknown> => {
    switch (job.name) {
      case MAINTENANCE_JOBS.sweepExpired.name:
        return sweep();
      default:
        throw new Error(`Bilinmeyen bakım işi: ${job.name}`);
    }
  };
}
