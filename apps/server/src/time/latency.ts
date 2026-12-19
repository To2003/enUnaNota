/** SPEC §9: one-way latency estimate = EWMA(rtt / 2), α = 0.3. The engine caps it at 150 ms. */
export class LatencyTracker {
  private value: number | null = null;
  samples = 0;

  constructor(private readonly alpha = 0.3) {}

  addRtt(rttMs: number): void {
    const oneWay = Math.max(0, rttMs) / 2;
    this.value = this.value === null ? oneWay : this.alpha * oneWay + (1 - this.alpha) * this.value;
    this.samples++;
  }

  get latencyMs(): number {
    return Math.round(this.value ?? 0);
  }
}
