// Yedek tarama döngüsü (ADR-037). BullMQ'dan bağımsız: Redis düşse de süresi geçen atamalar en geç bir aralık
// sonra yeniden atanır. Her worker kopyası kendi döngüsünü çalıştırır; core satırları SKIP LOCKED ile kilitlediği için
// aynı atama iki kez işlenmez. Bir tur bitmeden yenisi başlamaz.

export interface SweepLog {
  info(obj: object, msg?: string): void;
  error(obj: object, msg?: string): void;
}

export interface SweepLoop {
  /** süren tur bitene kadar bekler */
  stop(): Promise<void>;
}

export function startSweepLoop(
  run: () => Promise<number>,
  opts: { intervalMs: number; log: SweepLog; /** log satırlarında görünür */ label?: string },
): SweepLoop {
  const label = opts.label ?? "yedek tarama";
  let timer: ReturnType<typeof setTimeout> | null = null;
  let current: Promise<void> | null = null;
  let stopped = false;

  const tick = () => {
    timer = null;
    current = run()
      .then((closed) => {
        if (closed) opts.log.info({ closed }, `${label}: ${closed} kayıt işlendi`);
      })
      .catch((err: unknown) => opts.log.error({ err }, `${label} başarısız; bir sonraki turda tekrar denenecek`))
      .finally(() => {
        current = null;
        if (!stopped) timer = setTimeout(tick, opts.intervalMs);
      });
  };
  timer = setTimeout(tick, 0);

  return {
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      await current;
    },
  };
}
