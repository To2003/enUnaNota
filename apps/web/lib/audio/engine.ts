'use client';

export interface PlayOrder {
  /** Server time when the sound must start. */
  startAt: number;
  durationMs: number;
  offsetMs: number;
}

const FADE_S = 0.04;
const LATE_TOLERANCE_S = 0.15;

/**
 * Web Audio engine (SPEC §8.3, ADR-005): preloaded AudioBuffers, exact 1 s cuts with
 * `source.start(when, offset, duration)`, 40 ms fade-out and server-time scheduling (§8.4).
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  analyser: AnalyserNode | null = null;
  private current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer>>();

  get unlocked() {
    return this.ctx?.state === 'running';
  }

  private ensure(): AudioContext {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.75;
      this.master.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /** Must run inside a user gesture: iOS only plays audio after this. */
  async unlock(): Promise<boolean> {
    const ctx = this.ensure();
    await ctx.resume();
    const silent = ctx.createBuffer(1, 1, 22050);
    const src = ctx.createBufferSource();
    src.buffer = silent;
    src.connect(ctx.destination);
    src.start(0);
    return ctx.state === 'running';
  }

  /** Fetch + decode once per url (single-use tokens: never fetch twice). */
  load(url: string): Promise<AudioBuffer> {
    const hit = this.buffers.get(url);
    if (hit) return hit;
    const ctx = this.ensure();
    const p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`audio ${r.status}`);
        return r.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data));
    p.catch(() => this.buffers.delete(url));
    this.buffers.set(url, p);
    if (this.buffers.size > 6) this.buffers.delete(this.buffers.keys().next().value as string);
    return p;
  }

  play(buffer: AudioBuffer, order: PlayOrder, serverNow: () => number) {
    const ctx = this.ensure();
    this.stop();
    let offset = order.offsetMs / 1000;
    let duration = order.durationMs / 1000;
    const delay = (order.startAt - serverNow()) / 1000;
    if (delay < -LATE_TOLERANCE_S) {
      // Arrived late: start now but skip ahead so it ends at the same time everywhere.
      offset += -delay;
      duration -= -delay;
      if (duration <= 0.05) return;
    }
    const when = ctx.currentTime + Math.max(0, delay);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(this.master as GainNode);
    gain.gain.setValueAtTime(1, when);
    gain.gain.setValueAtTime(1, Math.max(when, when + duration - FADE_S));
    gain.gain.linearRampToValueAtTime(0, when + duration);
    source.start(when, Math.min(offset, Math.max(0, buffer.duration - 0.05)), duration);
    this.current = { source, gain };
    source.onended = () => {
      if (this.current?.source === source) this.current = null;
    };
  }

  stop() {
    const cur = this.current;
    if (!cur || !this.ctx) return;
    const t = this.ctx.currentTime;
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + 0.02);
    try {
      cur.source.stop(t + 0.03);
    } catch {
      // already stopped
    }
    this.current = null;
  }

  get playing() {
    return this.current !== null;
  }

  /** Short synthesized SFX (no song audio): buzz, correct, wrong, tick, podium. */
  sfx(kind: 'buzz' | 'correct' | 'wrong' | 'tick' | 'podium') {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const tone = (
      freq: number,
      start: number,
      len: number,
      type: OscillatorType = 'square',
      vol = 0.12,
    ) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t + start);
      g.gain.setValueAtTime(vol, t + start);
      g.gain.exponentialRampToValueAtTime(0.0001, t + start + len);
      o.connect(g).connect(ctx.destination);
      o.start(t + start);
      o.stop(t + start + len + 0.02);
    };
    switch (kind) {
      case 'buzz':
        tone(180, 0, 0.35, 'sawtooth', 0.16);
        tone(90, 0, 0.35, 'square', 0.1);
        break;
      case 'correct':
        tone(660, 0, 0.12, 'triangle', 0.2);
        tone(880, 0.1, 0.12, 'triangle', 0.2);
        tone(1320, 0.2, 0.25, 'triangle', 0.18);
        break;
      case 'wrong':
        tone(220, 0, 0.18, 'sawtooth', 0.12);
        tone(160, 0.16, 0.3, 'sawtooth', 0.12);
        break;
      case 'tick':
        tone(1200, 0, 0.04, 'square', 0.05);
        break;
      case 'podium':
        [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.18));
        break;
    }
  }
}

export const audio = new AudioEngine();
