export interface ClockSample {
  t0: number;
  t1: number;
  ts: number;
}

/** SPEC §8.4: offset of the sample with the lowest RTT; offset = ts − (t0 + t1) / 2. */
export function bestOffset(samples: ClockSample[]): { offset: number; rtt: number } | null {
  let best: { offset: number; rtt: number } | null = null;
  for (const s of samples) {
    const rtt = s.t1 - s.t0;
    if (rtt < 0) continue;
    if (!best || rtt < best.rtt) best = { rtt, offset: s.ts - (s.t0 + s.t1) / 2 };
  }
  return best;
}

type PingFn = (t0: number) => Promise<{ t0: number; ts: number }>;

/** Keeps `serverNow()` in sync: 5 pings on connect and every 30 s. */
export class ClockSync {
  offset = 0;
  rtt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly ping: PingFn,
    private readonly now: () => number = () => Date.now(),
  ) {}

  serverNow = (): number => this.now() + this.offset;

  async sync(count = 5): Promise<void> {
    const samples: ClockSample[] = [];
    for (let i = 0; i < count; i++) {
      const t0 = this.now();
      try {
        const res = await this.ping(t0);
        samples.push({ t0, t1: this.now(), ts: res.ts });
      } catch {
        // a lost ping is just one sample less
      }
    }
    const best = bestOffset(samples);
    if (best) {
      this.offset = best.offset;
      this.rtt = best.rtt;
    }
  }

  start(everyMs = 30_000) {
    this.stop();
    void this.sync();
    this.timer = setInterval(() => void this.sync(), everyMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
