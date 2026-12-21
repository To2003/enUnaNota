import { LRUCache } from 'lru-cache';
import type {
  FetchLike,
  SpotifyApi,
  SpotifyCollectionTrack,
  SpotifyCollectionType,
  SpotifyMeta,
} from './types';

const UA = 'Mozilla/5.0 (compatible; LaSacoBot/1.0; +link preview)';

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
}

function meta(html: string, name: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
    'i',
  );
  const m = re.exec(html);
  const v = m?.[1] ?? m?.[2];
  return v ? decodeEntities(v).trim() : null;
}

/** Extract artist / duration from the public track page (OpenGraph + music:* meta + <title>). */
export function parseSpotifyPage(html: string): {
  title: string | null;
  artist: string | null;
  durationS: number | null;
} {
  const title = meta(html, 'og:title');
  let artist = meta(html, 'music:musician_description');
  if (!artist) {
    const pageTitle = /<title>([^<]*)<\/title>/i.exec(html)?.[1];
    const m =
      pageTitle &&
      /(?:song|canción)(?: and lyrics| y letra)? (?:by|de|por) (.+?) \| Spotify/i.exec(
        decodeEntities(pageTitle),
      );
    if (m?.[1]) artist = m[1].trim();
  }
  if (!artist) {
    // "Luis Fonsi, Daddy Yankee · VIDA · Song · 2019" or "Listen to X on Spotify. Artist · Song · 2017."
    let desc = meta(html, 'og:description');
    if (desc) {
      desc = desc
        .replace(/^Listen to .+? on Spotify\.\s*/i, '')
        .replace(/^Escuchá .+? en Spotify\.\s*/i, '');
      const first = desc.split(' · ')[0]?.trim();
      if (first && !/^(song|canción)$/i.test(first)) artist = first;
    }
  }
  const dur = Number(meta(html, 'music:duration'));
  return { title, artist, durationS: Number.isFinite(dur) && dur > 0 ? dur : null };
}

/**
 * Tracks of a public playlist / album from the embed player page (`open.spotify.com/embed/…`):
 * the page carries the whole list (title, artists, duration) in its `__NEXT_DATA__` JSON.
 * No Web API, no login, nothing is played from Spotify (ADR-013). null when the shape changed.
 */
export function parseSpotifyEmbed(html: string): SpotifyCollectionTrack[] | null {
  const m = /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  if (!m?.[1]) return null;
  let list: unknown;
  try {
    const data = JSON.parse(m[1]) as {
      props?: { pageProps?: { state?: { data?: { entity?: { trackList?: unknown } } } } };
    };
    list = data.props?.pageProps?.state?.data?.entity?.trackList;
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  const tracks: SpotifyCollectionTrack[] = [];
  for (const raw of list as Array<Record<string, unknown>>) {
    const id = /^spotify:track:([A-Za-z0-9]{22})$/.exec(String(raw.uri ?? ''))?.[1];
    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!id || !title) continue;
    const artist =
      typeof raw.subtitle === 'string'
        ? raw.subtitle
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim() || null
        : null;
    const ms = typeof raw.duration === 'number' ? raw.duration : null;
    tracks.push({ id, title, artist, durationS: ms && ms > 0 ? Math.round(ms / 1000) : null });
  }
  return tracks;
}

/**
 * Spotify metadata WITHOUT the Web API (ADR-001/002): oEmbed for the title and thumbnail, then
 * the public page's OpenGraph for the artist (like any link unfurler). 4 s timeout on the page.
 */
export class SpotifyMetaClient implements SpotifyApi {
  private readonly cache = new LRUCache<string, SpotifyMeta>({ max: 5000, ttl: 24 * 60 * 60_000 });
  private readonly collections = new LRUCache<string, SpotifyCollectionTrack[]>({
    max: 200,
    ttl: 10 * 60_000,
  });

  constructor(private readonly fetchFn: FetchLike = fetch) {}

  async getTrackMeta(id: string): Promise<SpotifyMeta | null> {
    const hit = this.cache.get(id);
    if (hit) return hit;
    const trackUrl = `https://open.spotify.com/track/${id}`;
    let title: string | null = null;
    let thumbnail: string | null = null;
    try {
      const res = await this.fetchFn(
        `https://open.spotify.com/oembed?url=${encodeURIComponent(trackUrl)}`,
        {
          signal: AbortSignal.timeout(4000),
          headers: { 'user-agent': UA },
        },
      );
      if (res.ok) {
        const body = (await res.json()) as { title?: string; thumbnail_url?: string };
        title = body.title?.trim() || null;
        thumbnail = body.thumbnail_url ?? null;
      }
    } catch {
      // fall through to the page
    }
    let artist: string | null = null;
    let durationS: number | null = null;
    try {
      const res = await this.fetchFn(trackUrl, {
        signal: AbortSignal.timeout(4000),
        headers: { 'user-agent': UA, 'accept-language': 'en' },
      });
      if (res.ok) {
        const page = parseSpotifyPage(await res.text());
        title ??= page.title;
        artist = page.artist;
        durationS = page.durationS;
      }
    } catch {
      // SPEC: if the page fails we continue with the title only
    }
    if (!title) return null;
    const result = { title, artist, thumbnail, durationS };
    this.cache.set(id, result);
    return result;
  }

  async getCollectionTracks(
    type: SpotifyCollectionType,
    id: string,
  ): Promise<SpotifyCollectionTrack[] | null> {
    const key = `${type}:${id}`;
    const hit = this.collections.get(key);
    if (hit) return hit;
    try {
      const res = await this.fetchFn(`https://open.spotify.com/embed/${type}/${id}`, {
        signal: AbortSignal.timeout(8000),
        headers: { 'user-agent': UA, 'accept-language': 'en' },
      });
      if (!res.ok) return null;
      const tracks = parseSpotifyEmbed(await res.text());
      if (tracks?.length) this.collections.set(key, tracks);
      return tracks;
    } catch {
      return null;
    }
  }
}
