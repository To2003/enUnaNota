import Bottleneck from 'bottleneck';
import { LRUCache } from 'lru-cache';
import type { DeezerApi, DeezerError, DeezerTrack, FetchLike } from './types';

const API = 'https://api.deezer.com';
const QUOTA_ERROR = 4;

export class DeezerQuotaError extends Error {}

function isDeezerError(x: unknown): x is DeezerError {
  return typeof x === 'object' && x !== null && 'error' in x;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Deezer public API client. Every call goes through ONE limiter per process (50 req / 5 s,
 * SPEC §8.1) and retries with backoff when Deezer answers the quota error (code 4).
 */
export class DeezerClient implements DeezerApi {
  private readonly limiter: Bottleneck;
  private readonly searchCache = new LRUCache<string, DeezerTrack[]>({
    max: 2000,
    ttl: 60 * 60_000,
  });

  constructor(
    private readonly fetchFn: FetchLike = fetch,
    opts: { reservoir?: number; intervalMs?: number; retryDelayMs?: number } = {},
  ) {
    const reservoir = opts.reservoir ?? 50;
    this.limiter = new Bottleneck({
      reservoir,
      reservoirRefreshAmount: reservoir,
      reservoirRefreshInterval: opts.intervalMs ?? 5000,
      maxConcurrent: 5,
    });
    this.retryDelayMs = opts.retryDelayMs ?? 1000;
  }

  private readonly retryDelayMs: number;

  private async get<T>(path: string): Promise<T | null> {
    for (let attempt = 0; attempt < 3; attempt++) {
      const res = await this.limiter.schedule(() =>
        this.fetchFn(`${API}${path}`, { signal: AbortSignal.timeout(6000) }),
      );
      if (!res.ok) {
        if (res.status === 404) return null;
        throw new Error(`deezer ${res.status}`);
      }
      const body: unknown = await res.json();
      if (isDeezerError(body)) {
        if (body.error.code === QUOTA_ERROR) {
          await sleep(this.retryDelayMs * (attempt + 1));
          continue;
        }
        // 800 = no data (unknown id)
        return null;
      }
      return body as T;
    }
    throw new DeezerQuotaError('deezer quota exceeded');
  }

  async search(query: string, limit = 5): Promise<DeezerTrack[]> {
    const k = `${limit}:${query}`;
    const hit = this.searchCache.get(k);
    if (hit) return hit;
    const body = await this.get<{ data?: DeezerTrack[] }>(
      `/search?q=${encodeURIComponent(query)}&limit=${limit}`,
    );
    const data = body?.data ?? [];
    this.searchCache.set(k, data);
    return data;
  }

  async getTrack(id: number): Promise<DeezerTrack | null> {
    return this.get<DeezerTrack>(`/track/${id}`);
  }

  async getPlaylistTracks(id: number, limit = 200): Promise<DeezerTrack[]> {
    const body = await this.get<{ data?: DeezerTrack[] }>(`/playlist/${id}/tracks?limit=${limit}`);
    return body?.data ?? [];
  }

  async expandShortLink(url: string): Promise<string | null> {
    try {
      const res = await this.fetchFn(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(4000),
      });
      const location = res.headers.get('location');
      if (location) return location;
      // Some short links answer 200 with an HTML page that contains the final URL.
      const html = await res.text();
      return /https?:\/\/www\.deezer\.com\/[^\s"'<>]+/.exec(html)?.[0] ?? null;
    } catch {
      return null;
    }
  }
}
