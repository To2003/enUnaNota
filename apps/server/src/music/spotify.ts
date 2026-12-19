import { LRUCache } from 'lru-cache';
import type { FetchLike, SpotifyApi, SpotifyMeta } from './types';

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
 * Spotify metadata WITHOUT the Web API (ADR-001/002): oEmbed for the title and thumbnail, then
 * the public page's OpenGraph for the artist (like any link unfurler). 4 s timeout on the page.
 */
export class SpotifyMetaClient implements SpotifyApi {
  private readonly cache = new LRUCache<string, SpotifyMeta>({ max: 5000, ttl: 24 * 60 * 60_000 });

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
}
