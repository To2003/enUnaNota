import { randomBytes } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import type { DeezerApi, FetchLike } from './types';

/**
 * Opaque, single-use audio tokens (SPEC §8.2): the client never sees the Deezer id nor the
 * title before the reveal. ≥ 128 bits, TTL 90 s.
 */
export class AudioTokenStore {
  private readonly tokens = new Map<string, { deezerId: number; expiresAt: number }>();

  constructor(
    private readonly ttlMs = 90_000,
    private readonly now: () => number = Date.now,
  ) {}

  issue(deezerId: number): string {
    this.sweep();
    const token = randomBytes(18).toString('base64url');
    this.tokens.set(token, { deezerId, expiresAt: this.now() + this.ttlMs });
    return token;
  }

  /** Returns the Deezer id and burns the token. */
  consume(token: string): number | null {
    const entry = this.tokens.get(token);
    this.tokens.delete(token);
    if (!entry || entry.expiresAt < this.now()) return null;
    return entry.deezerId;
  }

  private sweep() {
    const now = this.now();
    for (const [t, e] of this.tokens) if (e.expiresAt < now) this.tokens.delete(t);
  }

  get size() {
    return this.tokens.size;
  }
}

export interface AudioSource {
  /** MP3 (or WAV in fixtures) bytes of the preview. */
  load(deezerId: number): Promise<{ bytes: Uint8Array; contentType: string } | null>;
}

/** Fetches a FRESH preview URL each time (they expire) and caches bytes ≤ 10 min, 50 MB. */
export class DeezerAudioSource implements AudioSource {
  private readonly cache = new LRUCache<number, Uint8Array>({
    maxSize: 50 * 1024 * 1024,
    sizeCalculation: (b) => b.byteLength || 1,
    ttl: 10 * 60_000,
  });

  constructor(
    private readonly deezer: DeezerApi,
    private readonly fetchFn: FetchLike = fetch,
  ) {}

  async load(deezerId: number) {
    const hit = this.cache.get(deezerId);
    if (hit) return { bytes: hit, contentType: 'audio/mpeg' };
    const track = await this.deezer.getTrack(deezerId);
    if (!track?.preview) return null;
    const res = await this.fetchFn(track.preview, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    this.cache.set(deezerId, bytes);
    return { bytes, contentType: 'audio/mpeg' };
  }
}

/**
 * Generates a short WAV melody that is unique per id: lets the whole game run without network
 * (tests, E2E, offline dev with MUSIC_FIXTURES=1).
 */
export function generateMelodyWav(seed: number, seconds = 15, sampleRate = 16000): Uint8Array {
  const n = seconds * sampleRate;
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  // pentatonic notes picked by a seeded LCG
  const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
  let x = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296;
  const noteLen = Math.floor(sampleRate * (0.18 + rnd() * 0.2));
  const notes = Array.from(
    { length: Math.ceil(n / noteLen) },
    () => scale[Math.floor(rnd() * scale.length)] ?? 440,
  );
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const f = notes[Math.floor(i / noteLen)] ?? 440;
    phase += (2 * Math.PI * f) / sampleRate;
    const pos = (i % noteLen) / noteLen;
    const env = Math.min(1, pos * 20) * Math.min(1, (1 - pos) * 6);
    const sample = (Math.sin(phase) * 0.6 + Math.sin(phase * 2) * 0.2) * env * 0.5;
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return new Uint8Array(buf);
}
