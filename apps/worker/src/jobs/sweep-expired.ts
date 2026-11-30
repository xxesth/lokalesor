// Yedek tarama (dakikada bir): süre işi kaybolduysa ya da saat ileri sarıldıysa süresi geçmiş atamaları kapatır.
import { sweepExpired, type CoreContext } from "@lokale/core";

export function sweepExpiredJob(ctx: CoreContext) {
  return async (): Promise<number> => sweepExpired(ctx);
}
