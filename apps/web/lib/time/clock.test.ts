import { describe, expect, it } from 'vitest';
import { bestOffset, ClockSync } from './clock';

describe('clock sync (SPEC §8.4)', () => {
  it('uses the sample with the lowest RTT', () => {
    expect(
      bestOffset([
        { t0: 0, t1: 200, ts: 5150 }, // rtt 200 → offset 5050
        { t0: 1000, t1: 1040, ts: 6020 }, // rtt 40 → offset 5000
        { t0: 2000, t1: 1990, ts: 0 }, // clock went backwards: ignored
      ]),
    ).toEqual({ rtt: 40, offset: 5000 });
    expect(bestOffset([])).toBeNull();
  });

  it('converges to the server clock with asymmetric jitter', async () => {
    let local = 1000;
    const serverAhead = 123_456;
    const delays = [
      [80, 20],
      [10, 10],
      [50, 90],
      [15, 12],
      [200, 30],
    ];
    let i = 0;
    const clock = new ClockSync(
      async (t0) => {
        const [up, down] = delays[i++ % delays.length]!;
        local = t0 + up!;
        const ts = local + serverAhead;
        local += down!;
        return { t0, ts };
      },
      () => local,
    );
    await clock.sync(5);
    expect(Math.abs(clock.serverNow() - (local + serverAhead))).toBeLessThanOrEqual(2);
    expect(clock.rtt).toBe(20);
  });
});
