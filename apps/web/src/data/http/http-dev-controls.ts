import type { DemoControls } from "../repository";
import { httpRequest } from "./http-request";

const config = { method: "POST", path: "/api/dev/config" } as const;
const clockRoute = { method: "GET", path: "/api/dev/clock" } as const;
let clockOffsetMs = 0;

export function httpNow(): number {
  return Date.now() + clockOffsetMs;
}

export function syncHttpClock(): () => void {
  let active = true;
  let pending = false;
  async function sync() {
    if (pending) return;
    pending = true;
    try {
      const { offsetMs } = await httpRequest<{ offsetMs: number }>(clockRoute);
      if (active) clockOffsetMs = offsetMs;
    } catch {
      // Keep the last known offset during a temporary outage.
    } finally {
      pending = false;
    }
  }
  void sync();
  const timer = setInterval(() => void sync(), 5_000);
  return () => {
    active = false;
    clearInterval(timer);
    clockOffsetMs = 0;
  };
}

export const httpDemoControls: DemoControls = {
  resetDemo: () => httpRequest({ method: "POST", path: "/api/dev/reset" }),
  advanceTime: (advanceMs) => httpRequest(config, { body: { advanceMs } }),
  setReassignAfterMinutes: (reassignAfterMinutes) => httpRequest(config, { body: { reassignAfterMinutes } }),
  runScheduler: () => httpRequest(config, { body: { runScheduler: true } }),
  getDebugState: () => httpRequest({ method: "GET", path: "/api/dev/state" }),
};
