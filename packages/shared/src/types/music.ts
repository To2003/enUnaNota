/** A Deezer track that can be played (SPEC §8.1). Never includes the preview URL. */
export interface TrackCandidate {
  deezerId: number;
  title: string;
  artist: string;
  album: string | null;
  cover: string | null;
  durationS: number | null;
  deezerUrl: string;
  /** 0..1, only for matches coming from a Spotify link or a search. */
  confidence?: number;
}

export type ResolveStatus = 'ok' | 'ambiguous' | 'no_preview' | 'invalid' | 'not_found';
export type ResolveSource =
  'spotify' | 'spotify_playlist' | 'deezer' | 'deezer_playlist' | 'search';
/** spotify_playlist: a Spotify playlist/album we could not read; spotify_artist: not supported. */
export type InvalidReason =
  'spotify_playlist' | 'spotify_artist' | 'unsupported_link' | 'fetch_failed' | 'too_many';

export interface ResolvedItem {
  /** The line or link the user pasted. */
  input: string;
  source: ResolveSource | null;
  status: ResolveStatus;
  track?: TrackCandidate;
  /** Up to 3 options for "¿Es esta?" when status = ambiguous. */
  candidates?: TrackCandidate[];
  reason?: InvalidReason;
  /** What we understood from the link (Spotify metadata), to show while confirming. */
  hint?: { title: string; artist: string | null };
}

export interface ResolveResponse {
  items: ResolvedItem[];
}
