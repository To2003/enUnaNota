import { normalizeTitle, titleSimilarity } from '@lasaco/shared';
import type { EngineTrack, ResolvedItem, TrackCandidate } from '@lasaco/shared';
import { parseInput, MAX_ITEMS, type ParsedInput } from './parse';
import type { DeezerApi, DeezerTrack, SpotifyApi } from './types';

export const AUTO_ACCEPT_CONFIDENCE = 0.85;

export function toCandidate(t: DeezerTrack, confidence?: number): TrackCandidate {
  return {
    deezerId: t.id,
    title: t.title,
    artist: t.artist.name,
    album: t.album?.title ?? null,
    cover: t.album?.cover_medium ?? null,
    durationS: t.duration ?? null,
    deezerUrl: t.link ?? `https://www.deezer.com/track/${t.id}`,
    ...(confidence !== undefined ? { confidence: Math.round(confidence * 1000) / 1000 } : {}),
  };
}

export function toEngineTrack(t: DeezerTrack, addedBy: string | null = null): EngineTrack {
  const aliases =
    t.title_short && normalizeTitle(t.title_short) !== normalizeTitle(t.title)
      ? [t.title_short]
      : [];
  return {
    id: String(t.id),
    title: t.title,
    artist: t.artist.name,
    aliases,
    addedBy,
    cover: t.album?.cover_big ?? t.album?.cover_medium ?? null,
    deezerUrl: t.link ?? `https://www.deezer.com/track/${t.id}`,
  };
}

const hasPreview = (t: DeezerTrack) => Boolean(t.preview) && t.readable !== false;

/** "Song (feat. X) - Remastered 2011" → "Song" for the Deezer query (keeps accents). */
function searchableTitle(title: string): string {
  let s = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
  const dash = s.indexOf(' - ');
  if (dash > 0) s = s.slice(0, dash);
  return s.replace(/["]/g, '').replace(/\s+/g, ' ').trim();
}

/** SPEC §8.1: title × 0.6 + artist × 0.3 + 0.1 if the duration is within ±5 s. */
export function scoreCandidate(
  meta: { title: string; artist: string | null; durationS: number | null },
  t: DeezerTrack,
): number {
  const title = Math.max(
    titleSimilarity(meta.title, t.title),
    t.title_short ? titleSimilarity(meta.title, t.title_short) : 0,
  );
  const artist = meta.artist ? titleSimilarity(meta.artist, t.artist.name) : 0;
  const duration =
    meta.durationS && t.duration && Math.abs(meta.durationS - t.duration) <= 5 ? 0.1 : 0;
  const variant = VERSION_RE.test(t.title) && !VERSION_RE.test(meta.title) ? 0.05 : 0;
  return title * 0.6 + artist * 0.3 + duration - variant;
}

/** Remixes, live versions, covers… lose a bit against the original when Spotify didn't ask for one. */
const VERSION_RE = /\b(remix|live|en vivo|karaoke|cover|instrumental|acoustic|acústico)\b/i;

export class MusicResolver {
  constructor(
    private readonly deezer: DeezerApi,
    private readonly spotify: SpotifyApi,
  ) {}

  async resolve(text: string): Promise<ResolvedItem[]> {
    const parsed = parseInput(text);
    const items: ResolvedItem[] = [];
    for (const p of parsed) {
      if (items.length >= MAX_ITEMS) {
        items.push({ input: p.raw, source: null, status: 'invalid', reason: 'too_many' });
        break;
      }
      try {
        items.push(...(await this.resolveOne(p)));
      } catch {
        items.push({ input: p.raw, source: null, status: 'invalid', reason: 'fetch_failed' });
      }
    }
    return items.slice(0, MAX_ITEMS + 1);
  }

  private async resolveOne(p: ParsedInput): Promise<ResolvedItem[]> {
    switch (p.kind) {
      case 'unsupported':
        return [{ input: p.raw, source: null, status: 'invalid', reason: 'unsupported_link' }];
      case 'spotify_collection':
        return [{ input: p.raw, source: 'spotify', status: 'invalid', reason: 'spotify_playlist' }];
      case 'deezer_short': {
        const target = await this.deezer.expandShortLink(p.url);
        const next = target ? parseInput(target)[0] : undefined;
        if (!next || next.kind === 'deezer_short' || next.kind === 'search') {
          return [{ input: p.raw, source: null, status: 'invalid', reason: 'unsupported_link' }];
        }
        return (await this.resolveOne({ ...next, raw: p.raw } as ParsedInput)).map((i) => ({
          ...i,
          input: p.raw,
        }));
      }
      case 'deezer_track': {
        const t = await this.deezer.getTrack(p.id);
        if (!t) return [{ input: p.raw, source: 'deezer', status: 'not_found' }];
        return [
          {
            input: p.raw,
            source: 'deezer',
            status: hasPreview(t) ? 'ok' : 'no_preview',
            track: toCandidate(t),
          },
        ];
      }
      case 'deezer_playlist': {
        const tracks = await this.deezer.getPlaylistTracks(p.id, MAX_ITEMS);
        if (!tracks.length)
          return [{ input: p.raw, source: 'deezer_playlist', status: 'not_found' }];
        return tracks.map((t) => ({
          input: p.raw,
          source: 'deezer_playlist' as const,
          status: hasPreview(t) ? ('ok' as const) : ('no_preview' as const),
          track: toCandidate(t),
        }));
      }
      case 'spotify_track':
        return [await this.resolveSpotify(p.id, p.raw)];
      case 'search':
        return [await this.resolveSearch(p.query, p.raw)];
    }
  }

  private async resolveSpotify(id: string, raw: string): Promise<ResolvedItem> {
    const meta = await this.spotify.getTrackMeta(id);
    if (!meta) return { input: raw, source: 'spotify', status: 'invalid', reason: 'fetch_failed' };
    const hint = { title: meta.title, artist: meta.artist };
    const title = searchableTitle(meta.title);
    const artist = meta.artist?.split(',')[0]?.trim() ?? null;
    // Strict search first; Deezer sometimes answers it with unrelated tracks (mixtapes,
    // covers), so when nothing playable is confident enough, also try a plain search.
    const queries = artist
      ? [`track:"${title}" artist:"${artist.replace(/"/g, '')}"`, `${title} ${artist}`]
      : [title];
    let results: DeezerTrack[] = [];
    for (const query of queries) {
      const found = await this.deezer.search(query);
      const known = new Set(results.map((t) => t.id));
      results = [...results, ...found.filter((t) => !known.has(t.id))];
      const confident = results.some(
        (t) => hasPreview(t) && scoreCandidate(meta, t) >= AUTO_ACCEPT_CONFIDENCE,
      );
      if (confident) break;
    }
    if (!results.length) return { input: raw, source: 'spotify', status: 'not_found', hint };
    const playable = results.filter(hasPreview);
    if (!playable.length) {
      return {
        input: raw,
        source: 'spotify',
        status: 'no_preview',
        hint,
        track: toCandidate(results[0] as DeezerTrack),
      };
    }
    const scored = playable
      .map((t) => ({ t, c: scoreCandidate(meta, t) }))
      .sort((a, b) => b.c - a.c);
    const best = scored[0];
    if (best && best.c >= AUTO_ACCEPT_CONFIDENCE) {
      return {
        input: raw,
        source: 'spotify',
        status: 'ok',
        hint,
        track: toCandidate(best.t, best.c),
      };
    }
    return {
      input: raw,
      source: 'spotify',
      status: 'ambiguous',
      hint,
      candidates: scored.slice(0, 3).map(({ t, c }) => toCandidate(t, c)),
    };
  }

  private async resolveSearch(query: string, raw: string): Promise<ResolvedItem> {
    const results = (await this.deezer.search(query, 8)).filter(hasPreview);
    if (!results.length) return { input: raw, source: 'search', status: 'not_found' };
    return {
      input: raw,
      source: 'search',
      status: 'ambiguous',
      candidates: results.slice(0, 3).map((t) => toCandidate(t)),
    };
  }

  /** Fresh metadata for the tracks of a room (titles stay on the server). */
  async getEngineTracks(ids: number[], addedBy: string | null = null): Promise<EngineTrack[]> {
    const out: EngineTrack[] = [];
    for (const id of [...new Set(ids)]) {
      const t = await this.deezer.getTrack(id);
      if (t && hasPreview(t)) out.push(toEngineTrack(t, addedBy));
    }
    return out;
  }

  async getTrackCandidate(id: number): Promise<TrackCandidate | null> {
    const t = await this.deezer.getTrack(id);
    return t && hasPreview(t) ? toCandidate(t) : null;
  }
}
