// Browser features access data adapters through this module (CLAUDE.md #2).
import type { AuthPort, Clock, DemoControls, Repository } from "./repository";
import { httpAuth } from "./http/http-auth";
import { httpDemoControls, httpNow, syncHttpClock } from "./http/http-dev-controls";
import { closeRealtime, httpRepository } from "./http/http-repository";
import { mockAuth } from "./mock/mock-auth";
import { mockDemoControls, mockRepository } from "./mock/mock-repository";
import { startMockScheduler } from "./mock/scheduler";
import { getStore } from "./mock/store";
import { isHttpMode } from "./source";

export { isHttpMode } from "./source";
export { accountAuth } from "./http/account-auth";

export function getRepository(): Repository {
  return isHttpMode ? httpRepository : mockRepository;
}

export function getAuth(): AuthPort {
  return isHttpMode ? httpAuth : mockAuth;
}

/** Sadece geliştirme / demo. Gerçek arka uçta /api/dev uç noktalarına gider. */
export function getDemoControls(): DemoControls {
  return isHttpMode ? httpDemoControls : mockDemoControls;
}

export const clock: Clock = {
  now: () => isHttpMode ? httpNow() : getStore().now(),
};

export function syncDataClock(): (() => void) | undefined {
  return isHttpMode && process.env.NODE_ENV === "development" ? syncHttpClock() : undefined;
}

export function closeDataSession(): void {
  if (isHttpMode) closeRealtime();
}

/** Saat ya da demo ayarı değişince (zamanı ileri sar, sıfırla) haber ver. */
export function onDataReset(cb: () => void): () => void {
  return getStore().onAnyChange(cb);
}

export function startBackgroundJobs() {
  startMockScheduler();
}

export type { AuthPort, DemoControls, Repository } from "./repository";
