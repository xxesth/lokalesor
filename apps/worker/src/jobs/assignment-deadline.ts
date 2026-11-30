// Atamanın süresi doldu → sıradaki lokale geç ya da açık havuza düş.
// Erken ya da geç gelen iş zararsızdır: core sadece hâlâ bekleyen ve süresi geçmiş atamayı kapatır.
// Gözden kaçan (ör. /dev'de zaman ileri sarıldı) atamaları sweep-expired yakalar.
import { closeAndReassign, type AssignmentDeadlineData, type CoreContext } from "@lokale/core";
import type { Job } from "bullmq";

export function assignmentDeadline(ctx: CoreContext) {
  return async (job: Job<AssignmentDeadlineData>): Promise<string> => {
    const result = await closeAndReassign(ctx, job.data.assignmentId, "expired");
    return result?.action ?? "skipped";
  };
}
