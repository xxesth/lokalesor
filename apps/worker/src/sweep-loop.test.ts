import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startSweepLoop } from "./sweep-loop";

const log = { info: vi.fn(), error: vi.fn() };
beforeEach(() => {
  vi.useFakeTimers();
  log.info.mockClear();
  log.error.mockClear();
});
afterEach(() => vi.useRealTimers());

describe("startSweepLoop", () => {
  it("hemen başlar, sonra her aralıkta bir tur atar", async () => {
    const run = vi.fn(async () => 0);
    const loop = startSweepLoop(run, { intervalMs: 1_000, log });
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3_000);
    expect(run).toHaveBeenCalledTimes(4);
    await loop.stop();
  });

  it("bir tur bitmeden yenisini başlatmaz", async () => {
    let finish!: () => void;
    const run = vi.fn(() => new Promise<number>((r) => (finish = () => r(0))));
    const loop = startSweepLoop(run, { intervalMs: 100, log });
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(100);
    expect(run).toHaveBeenCalledTimes(2);
    finish();
    await loop.stop();
  });

  it("hata turu düşürmez, loglanır ve döngü sürer", async () => {
    const run = vi.fn().mockRejectedValueOnce(new Error("db yok")).mockResolvedValue(2);
    const loop = startSweepLoop(run, { intervalMs: 100, log });
    await vi.advanceTimersByTimeAsync(150);
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(log.info).toHaveBeenCalledWith({ closed: 2 }, expect.any(String));
    await loop.stop();
  });

  it("stop süren turu bekler ve yeni tur başlatmaz", async () => {
    let finish!: () => void;
    const run = vi.fn(() => new Promise<number>((r) => (finish = () => r(0))));
    const loop = startSweepLoop(run, { intervalMs: 100, log });
    await vi.advanceTimersByTimeAsync(0);
    let stopped = false;
    const p = loop.stop().then(() => (stopped = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toBe(false);
    finish();
    await p;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
