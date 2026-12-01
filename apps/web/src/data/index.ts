// Browser features access data adapters through this module (CLAUDE.md #2).
import type { AuthPort, Clock, DemoControls, Repository } from "./repository";
import { httpAuth } from "./http/http-auth";
import { mockAuth } from "./mock/mock-auth";
import { mockDemoControls, mockRepository } from "./mock/mock-repository";
import { startMockScheduler } from "./mock/scheduler";
import { getStore } from "./mock/store";
import { isHttpMode } from "./source";

export { isHttpMode } from "./source";

export function getRepository(): Repository {
  return mockRepository;
}

export function getAuth(): AuthPort {
  return isHttpMode ? httpAuth : mockAuth;
}

/** Sadece geliştirme / demo. Gerçek arka uçta /api/dev uç noktalarına gider. */
export function getDemoControls(): DemoControls {
  return mockDemoControls;
}

export const clock: Clock = {
  now: () => getStore().now(),
};

/** Saat ya da demo ayarı değişince (zamanı ileri sar, sıfırla) haber ver. */
export function onDataReset(cb: () => void): () => void {
  return getStore().onAnyChange(cb);
}

export function startBackgroundJobs() {
  startMockScheduler();
}

export type { AuthPort, DemoControls, Repository } from "./repository";
