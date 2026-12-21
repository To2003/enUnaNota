/** SPEC §8.1 — what a pasted text contains. */
export type ParsedInput =
  | { kind: 'spotify_track'; id: string; raw: string }
  | {
      kind: 'spotify_collection';
      collection: 'playlist' | 'album' | 'artist';
      id: string;
      raw: string;
    }
  | { kind: 'deezer_track'; id: number; raw: string }
  | { kind: 'deezer_playlist'; id: number; raw: string }
  | { kind: 'deezer_short'; url: string; raw: string }
  | { kind: 'search'; query: string; raw: string }
  | { kind: 'unsupported'; raw: string };

export const MAX_ITEMS = 200;

const SPOTIFY_TRACK =
  /open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?track\/([A-Za-z0-9]{22})/i;
const SPOTIFY_URI = /spotify:track:([A-Za-z0-9]{22})/i;
const SPOTIFY_COLLECTION =
  /open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(?:embed\/)?(playlist|album|artist)\/([A-Za-z0-9]{22})/i;
const SPOTIFY_COLLECTION_URI = /spotify:(playlist|album|artist):([A-Za-z0-9]{22})/i;
const DEEZER_TRACK = /deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?track\/(\d+)/i;
const DEEZER_PLAYLIST = /deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?playlist\/(\d+)/i;
const DEEZER_SHORT = /https?:\/\/(?:link\.deezer\.com|deezer\.page\.link)\/[^\s]+/i;
const URL_RE = /https?:\/\/[^\s]+|spotify:[a-z]+:[A-Za-z0-9]+/gi;

function parseToken(raw: string): ParsedInput {
  let m = SPOTIFY_TRACK.exec(raw) ?? SPOTIFY_URI.exec(raw);
  if (m?.[1]) return { kind: 'spotify_track', id: m[1], raw };
  m = SPOTIFY_COLLECTION.exec(raw) ?? SPOTIFY_COLLECTION_URI.exec(raw);
  if (m?.[1] && m[2]) {
    const collection = m[1].toLowerCase() as 'playlist' | 'album' | 'artist';
    return { kind: 'spotify_collection', collection, id: m[2], raw };
  }
  m = DEEZER_TRACK.exec(raw);
  if (m?.[1]) return { kind: 'deezer_track', id: Number(m[1]), raw };
  m = DEEZER_PLAYLIST.exec(raw);
  if (m?.[1]) return { kind: 'deezer_playlist', id: Number(m[1]), raw };
  m = DEEZER_SHORT.exec(raw);
  if (m) return { kind: 'deezer_short', url: m[0], raw };
  return { kind: 'unsupported', raw };
}

function key(p: ParsedInput): string {
  switch (p.kind) {
    case 'spotify_track':
    case 'deezer_track':
    case 'deezer_playlist':
      return `${p.kind}:${p.id}`;
    case 'deezer_short':
      return `${p.kind}:${p.url}`;
    case 'spotify_collection':
      return `${p.kind}:${p.collection}:${p.id}`;
    case 'search':
      return `search:${p.query.toLowerCase()}`;
    default:
      return `${p.kind}:${p.raw}`;
  }
}

/**
 * Splits a pasted text into items: every link found, and every line without links becomes a
 * free search ("título artista"). Duplicates are removed, order is kept.
 */
export function parseInput(text: string): ParsedInput[] {
  const out: ParsedInput[] = [];
  const seen = new Set<string>();
  const push = (p: ParsedInput) => {
    const k = key(p);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(p);
  };
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const urls = line.match(URL_RE);
    if (urls?.length) {
      for (const u of urls) push(parseToken(u.replace(/[),.;]+$/, '')));
      continue;
    }
    const query = line.replace(/\s+/g, ' ').slice(0, 120);
    if (query.length >= 2) push({ kind: 'search', query, raw: line });
  }
  return out;
}
