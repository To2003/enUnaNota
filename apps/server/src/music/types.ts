/** Raw Deezer API shapes (only the fields we use). */
export interface DeezerTrack {
  id: number;
  title: string;
  title_short?: string;
  duration?: number;
  preview?: string;
  link?: string;
  isrc?: string;
  readable?: boolean;
  artist: { name: string };
  album?: { title?: string; cover_medium?: string; cover_big?: string };
}

export interface DeezerError {
  error: { type?: string; message?: string; code?: number };
}

export interface DeezerApi {
  search(query: string, limit?: number): Promise<DeezerTrack[]>;
  /** Fresh call (contains a signed preview URL that expires). */
  getTrack(id: number): Promise<DeezerTrack | null>;
  getPlaylistTracks(id: number, limit?: number): Promise<DeezerTrack[]>;
  /** Follow a link.deezer.com redirect and return the final URL. */
  expandShortLink(url: string): Promise<string | null>;
}

export interface SpotifyMeta {
  title: string;
  artist: string | null;
  thumbnail: string | null;
  durationS: number | null;
}

export type SpotifyCollectionType = 'playlist' | 'album';

export interface SpotifyCollectionTrack {
  id: string;
  title: string;
  artist: string | null;
  durationS: number | null;
}

export interface SpotifyApi {
  getTrackMeta(id: string): Promise<SpotifyMeta | null>;
  /** Public playlist / album tracks from the embed player page (ADR-013). null = unreadable. */
  getCollectionTracks(
    type: SpotifyCollectionType,
    id: string,
  ): Promise<SpotifyCollectionTrack[] | null>;
}

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;
