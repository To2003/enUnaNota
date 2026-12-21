import { titleSimilarity } from '@lasaco/shared';
import { generateMelodyWav, type AudioSource } from './audio';
import type {
  DeezerApi,
  DeezerTrack,
  SpotifyApi,
  SpotifyCollectionTrack,
  SpotifyMeta,
} from './types';

/**
 * Offline catalog for MUSIC_FIXTURES=1 (tests, E2E, playing without network). The ids are
 * fake: they do not point to real Deezer/Spotify tracks.
 */
const CATALOG: Array<[string, string, number]> = [
  ['Despacito', 'Luis Fonsi', 229],
  ['Tusa', 'KAROL G', 200],
  ['La Bachata', 'Manuel Turizo', 162],
  ['Persiana Americana', 'Soda Stereo', 290],
  ['Ojitos Lindos', 'Bad Bunny', 258],
  ['Gasolina', 'Daddy Yankee', 192],
  ['De Música Ligera', 'Soda Stereo', 210],
  ['Mi Gente', 'J Balvin', 189],
  ['La Bicicleta', 'Carlos Vives', 225],
  ['Rayando el Sol', 'Maná', 250],
  ['Me Rehúso', 'Danny Ocean', 205],
  ['Tren al Sur', 'Los Prisioneros', 330],
  ['Ella No Es Tuya', 'Rochy RD', 242],
  ['Corazón Espinado', 'Santana', 276],
  ['La Flaca', 'Jarabe De Palo', 262],
  ['Pepas', 'Farruko', 287],
  ['Muchachos, Ahora Nos Volvimos a Ilusionar', 'La Mosca Tsé-Tsé', 180],
  ['Tití Me Preguntó', 'Bad Bunny', 243],
  ['Un Vestido y un Amor', 'Fito Páez', 231],
  ['En La Ciudad De La Furia', 'Soda Stereo', 345],
  ['Provenza', 'KAROL G', 210],
  ['Bzrp Music Sessions, Vol. 53', 'Bizarrap', 214],
  ['Sin Pijama', 'Becky G', 188],
  ['Ojos Así', 'Shakira', 238],
];

export const FIXTURE_BASE_ID = 900_001;

export const FIXTURE_TRACKS: DeezerTrack[] = CATALOG.map(([title, artist, duration], i) => {
  const id = FIXTURE_BASE_ID + i;
  return {
    id,
    title,
    title_short: title,
    duration,
    preview: `fixture://${id}`,
    link: `https://www.deezer.com/track/${id}`,
    artist: { name: artist },
    album: { title: `${title} (Single)`, cover_medium: null as unknown as string },
  };
});

/** Fake Spotify ids (22 chars) mapped to catalog entries: `fixtureSpotifyId(0)`… */
export function fixtureSpotifyId(i: number): string {
  return `LaSacoFixture${String(i).padStart(9, '0')}`;
}

export class FixtureDeezer implements DeezerApi {
  async search(query: string, limit = 5) {
    const q = query
      .replace(/track:|artist:|"/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return FIXTURE_TRACKS.map((t) => ({ t, s: titleSimilarity(q, `${t.title} ${t.artist.name}`) }))
      .filter((x) => x.s > 0.6)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map((x) => x.t);
  }
  async getTrack(id: number) {
    return FIXTURE_TRACKS.find((t) => t.id === id) ?? null;
  }
  async getPlaylistTracks(_id: number, limit = 200) {
    return FIXTURE_TRACKS.slice(0, limit);
  }
  async expandShortLink() {
    return `https://www.deezer.com/track/${FIXTURE_BASE_ID}`;
  }
}

export class FixtureSpotify implements SpotifyApi {
  async getTrackMeta(id: string): Promise<SpotifyMeta | null> {
    const m = /^LaSacoFixture(\d{9})$/.exec(id);
    const t = m ? FIXTURE_TRACKS[Number(m[1])] : undefined;
    return t
      ? { title: t.title, artist: t.artist.name, thumbnail: null, durationS: t.duration ?? null }
      : null;
  }

  /** Any playlist / album id → the first 8 catalog songs (offline dev and E2E). */
  async getCollectionTracks(): Promise<SpotifyCollectionTrack[]> {
    return FIXTURE_TRACKS.slice(0, 8).map((t, i) => ({
      id: fixtureSpotifyId(i),
      title: t.title,
      artist: t.artist.name,
      durationS: t.duration ?? null,
    }));
  }
}

export class FixtureAudioSource implements AudioSource {
  async load(deezerId: number) {
    return { bytes: generateMelodyWav(deezerId), contentType: 'audio/wav' };
  }
}
