import { describe, expect, it } from 'vitest';
import { parseInput } from '../src/music/parse';
import { parseSpotifyEmbed, parseSpotifyPage, SpotifyMetaClient } from '../src/music/spotify';
import { DeezerClient } from '../src/music/deezer';
import {
  AUTO_ACCEPT_CONFIDENCE,
  MusicResolver,
  scoreCandidate,
  toEngineTrack,
} from '../src/music/resolver';
import type { DeezerTrack } from '../src/music/types';
import { AudioTokenStore, generateMelodyWav } from '../src/music/audio';
import {
  FIXTURE_TRACKS,
  FixtureDeezer,
  FixtureSpotify,
  fixtureSpotifyId,
} from '../src/music/fixtures';
import { fakeFetch, fixture, html, json } from './helpers';

const DESPACITO = '6habFhsOp2NvshLv26DqMb';
const RAYANDO = '0aB1cD2eF3gH4iJ5kL6mN7';
const TUSA = '7k4t7uLgtOxPwTpFmtJNTY';
const BROKEN = '1111111111111111111111';

describe('parseInput (SPEC §8.1)', () => {
  it.each([
    [`https://open.spotify.com/track/${DESPACITO}`, 'spotify_track'],
    [`https://open.spotify.com/track/${DESPACITO}?si=abc123`, 'spotify_track'],
    [`https://open.spotify.com/intl-es/track/${DESPACITO}`, 'spotify_track'],
    [`https://open.spotify.com/intl-pt-BR/track/${DESPACITO}?si=x`, 'spotify_track'],
    [`spotify:track:${DESPACITO}`, 'spotify_track'],
    ['https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M', 'spotify_collection'],
    ['https://open.spotify.com/album/5C0YLr4OoRGFDaqWMlgJ4l', 'spotify_collection'],
    ['https://open.spotify.com/intl-es/playlist/3z0zQdiFbPdiZ1I7xRpqPx?si=f', 'spotify_collection'],
    ['spotify:playlist:3z0zQdiFbPdiZ1I7xRpqPx', 'spotify_collection'],
    ['https://open.spotify.com/artist/4q3ewBCX7sLwd24euuV69X', 'spotify_collection'],
    ['https://www.deezer.com/track/3135556', 'deezer_track'],
    ['https://www.deezer.com/es/track/3135556', 'deezer_track'],
    ['https://www.deezer.com/en/playlist/908622995', 'deezer_playlist'],
    ['https://link.deezer.com/s/30ZqfFxYk1ssgUoGTX3Hn', 'deezer_short'],
    ['https://www.youtube.com/watch?v=kJQP7kiw5Fk', 'unsupported'],
    ['despacito luis fonsi', 'search'],
  ])('%s → %s', (input, kind) => {
    expect(parseInput(input)[0]?.kind).toBe(kind);
  });

  it('extracts ids', () => {
    expect(parseInput(`https://open.spotify.com/track/${DESPACITO}?si=a`)[0]).toMatchObject({
      id: DESPACITO,
    });
    expect(parseInput('https://www.deezer.com/es/track/3135556')[0]).toMatchObject({ id: 3135556 });
    expect(
      parseInput('https://open.spotify.com/playlist/3z0zQdiFbPdiZ1I7xRpqPx?si=fOyxE96mQ4yuC9')[0],
    ).toMatchObject({ collection: 'playlist', id: '3z0zQdiFbPdiZ1I7xRpqPx' });
    expect(parseInput('spotify:album:3RQQmkQEvNCY4prGKE6oc5')[0]).toMatchObject({
      collection: 'album',
      id: '3RQQmkQEvNCY4prGKE6oc5',
    });
  });

  it('handles multi-line pastes (Spotify desktop Ctrl+A/Ctrl+C), blank lines and duplicates', () => {
    const text = [
      `https://open.spotify.com/track/${DESPACITO}`,
      '',
      `https://open.spotify.com/track/${DESPACITO}?si=dup`,
      `https://open.spotify.com/track/${RAYANDO} https://www.deezer.com/track/1001`,
      '   tusa karol g   ',
      'x',
    ].join('\n');
    expect(parseInput(text).map((p) => p.kind)).toEqual([
      'spotify_track',
      'spotify_track',
      'deezer_track',
      'search',
    ]);
  });
});

describe('Spotify metadata without the Web API (ADR-002)', () => {
  it('reads artist and duration from music:* meta', () => {
    expect(parseSpotifyPage(fixture('spotify/page-despacito.html'))).toEqual({
      title: 'Despacito',
      artist: 'Luis Fonsi, Daddy Yankee',
      durationS: 229,
    });
  });
  it('falls back to the <title> tag', () => {
    expect(parseSpotifyPage(fixture('spotify/page-title-only.html')).artist).toBe('Maná');
  });
  it('falls back to the old og:description format', () => {
    expect(parseSpotifyPage(fixture('spotify/page-old-description.html'))).toMatchObject({
      title: 'Tusa',
      artist: 'KAROL G & Nicki Minaj',
    });
  });
  it('parses REAL Spotify pages recorded on 2026-12-19 (test/fixtures/live)', () => {
    expect(
      parseSpotifyPage(fixture('live/spotify-page-6habFhsOp2NvshLv26DqMb.html')),
    ).toMatchObject({
      title: 'Despacito',
      artist: 'Luis Fonsi, Daddy Yankee',
    });
    expect(
      parseSpotifyPage(fixture('live/spotify-page-7k4t7uLgtOxPwTpFmtJNTY.html')),
    ).toMatchObject({
      title: 'Tusa',
      artist: 'KAROL G, Nicki Minaj',
    });
  });
  it('reads the whole playlist / album from a REAL embed page (ADR-013, recorded 2026-12-21)', () => {
    const playlist = parseSpotifyEmbed(
      fixture('live/spotify-embed-playlist-3z0zQdiFbPdiZ1I7xRpqPx.html'),
    );
    expect(playlist).toHaveLength(93);
    expect(playlist?.[0]).toEqual({
      id: '4BxzNZpcm1j3JczZzGNe2k',
      title: 'Bandoleros',
      artist: 'Don Omar, Tego Calderón',
      durationS: 305,
    });
    const album = parseSpotifyEmbed(
      fixture('live/spotify-embed-album-3RQQmkQEvNCY4prGKE6oc5.html'),
    );
    expect(album).toHaveLength(23);
    expect(album?.[0]).toMatchObject({ title: 'Moscow Mule', artist: 'Bad Bunny' });
  });
  it('gives up (null) when the embed page changes shape', () => {
    expect(parseSpotifyEmbed('<html>nada</html>')).toBeNull();
    expect(
      parseSpotifyEmbed('<script id="__NEXT_DATA__" type="application/json">{"props":{}}</script>'),
    ).toBeNull();
    expect(
      parseSpotifyEmbed('<script id="__NEXT_DATA__" type="application/json">{oops</script>'),
    ).toBeNull();
  });
  it('auto-accepts the right track from a REAL Deezer search response', () => {
    const real = JSON.parse(fixture('live/deezer-search-1.json')) as { data: DeezerTrack[] };
    const meta = { title: 'Persiana Americana', artist: 'Soda Stereo', durationS: 292 };
    const scored = real.data.map((t) => ({ t, score: scoreCandidate(meta, t) }));
    scored.sort((a, b) => b.score - a.score);
    expect(scored[0]?.t.title).toBe('Persiana Americana');
    expect(scored[0]?.score).toBeGreaterThanOrEqual(AUTO_ACCEPT_CONFIDENCE);
  });
  it('uses oEmbed for title/thumbnail and caches', async () => {
    const f = fakeFetch([
      [/oembed\?url=.*6habFhsOp2NvshLv26DqMb/, json('spotify/oembed-despacito.json')],
      [/open\.spotify\.com\/track\/6habFhsOp2NvshLv26DqMb/, html('spotify/page-despacito.html')],
    ]);
    const client = new SpotifyMetaClient(f);
    const meta = await client.getTrackMeta(DESPACITO);
    expect(meta).toMatchObject({
      title: 'Despacito',
      artist: 'Luis Fonsi, Daddy Yankee',
      durationS: 229,
    });
    expect(meta?.thumbnail).toContain('spotifycdn');
    await client.getTrackMeta(DESPACITO);
    expect(f.calls).toHaveLength(2);
  });
});

function makeResolver() {
  const f = fakeFetch([
    [/oembed\?url=.*6habFhsOp2NvshLv26DqMb/, json('spotify/oembed-despacito.json')],
    [/open\.spotify\.com\/track\/6habFhsOp2NvshLv26DqMb/, html('spotify/page-despacito.html')],
    [/oembed\?url=.*0aB1cD2eF3gH4iJ5kL6mN7/, () => Response.json({ title: 'Rayando el Sol' })],
    [/open\.spotify\.com\/track\/0aB1cD2eF3gH4iJ5kL6mN7/, html('spotify/page-title-only.html')],
    [
      /open\.spotify\.com\/track\/7k4t7uLgtOxPwTpFmtJNTY/,
      html('spotify/page-old-description.html'),
    ],
    [/1111111111111111111111/, () => Promise.reject(new Error('boom'))],
    [/api\.deezer\.com\/search.*despacito/i, json('deezer/search-despacito.json')],
    [/api\.deezer\.com\/search.*rayando/i, json('deezer/search-cover-only.json')],
    [/api\.deezer\.com\/search.*tusa/i, json('deezer/search-tusa-no-preview.json')],
    [/api\.deezer\.com\/search/, json('deezer/search-empty.json')],
    [/api\.deezer\.com\/track\/1001/, json('deezer/track-1001.json')],
    [/api\.deezer\.com\/track\/2001/, json('deezer/track-2001.json')],
    [/api\.deezer\.com\/track\//, json('deezer/error-not-found.json')],
    [/api\.deezer\.com\/playlist\/123\/tracks/, json('deezer/playlist-tracks.json')],
    [
      /link\.deezer\.com\/s\/abc/,
      () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://www.deezer.com/track/1001' },
        }),
    ],
  ]);
  return { resolver: new MusicResolver(new DeezerClient(f), new SpotifyMetaClient(f)), f };
}

describe('MusicResolver', () => {
  it('Spotify link with a confident Deezer match → ok', async () => {
    const { resolver, f } = makeResolver();
    const [item] = await resolver.resolve(
      `https://open.spotify.com/intl-es/track/${DESPACITO}?si=x`,
    );
    expect(item).toMatchObject({
      source: 'spotify',
      status: 'ok',
      track: { deezerId: 1001, artist: 'Luis Fonsi' },
    });
    expect(item?.track?.confidence).toBeGreaterThanOrEqual(0.85);
    expect(
      f.calls.some((u) => decodeURIComponent(u).includes('track:"Despacito" artist:"Luis Fonsi"')),
    ).toBe(true);
  });

  it('low confidence → ambiguous with top 3 "¿Es esta?"', async () => {
    const { resolver } = makeResolver();
    const [item] = await resolver.resolve(`https://open.spotify.com/track/${RAYANDO}`);
    expect(item).toMatchObject({
      status: 'ambiguous',
      hint: { title: 'Rayando el Sol', artist: 'Maná' },
    });
    expect(item?.candidates?.length).toBe(2);
  });

  it('match without preview → no_preview', async () => {
    const { resolver } = makeResolver();
    const [item] = await resolver.resolve(`https://open.spotify.com/track/${TUSA}`);
    expect(item).toMatchObject({ status: 'no_preview', hint: { title: 'Tusa' } });
  });

  it('Deezer links, playlists and short links', async () => {
    const { resolver } = makeResolver();
    const items = await resolver.resolve(
      [
        'https://www.deezer.com/track/1001',
        'https://www.deezer.com/track/2001',
        'https://www.deezer.com/track/9',
        'https://www.deezer.com/playlist/123',
        'https://link.deezer.com/s/abc',
      ].join('\n'),
    );
    // Despacito (1001) is also in the playlist and behind the short link: it counts once.
    expect(items.map((i) => [i.status, i.track?.deezerId ?? null])).toEqual([
      ['ok', 1001],
      ['no_preview', 2001],
      ['not_found', null],
      ['no_preview', 2001],
      ['ok', 4001],
    ]);
    const [short] = await resolver.resolve('https://link.deezer.com/s/abc');
    expect(short).toMatchObject({
      input: 'https://link.deezer.com/s/abc',
      track: { deezerId: 1001 },
    });
  });

  it('falls back to a plain search when the strict one returns unrelated tracks (REAL responses)', async () => {
    const THE_MAN = '5aWhs651KYM26HYM16kRdk';
    const f = fakeFetch([
      [/oembed\?url=.*5aWhs651KYM26HYM16kRdk/, json(`live/spotify-oembed-${THE_MAN}.json`)],
      [
        /open\.spotify\.com\/track\/5aWhs651KYM26HYM16kRdk/,
        html(`live/spotify-page-${THE_MAN}.html`),
      ],
      // Deezer's strict search answers with DJ Kay Slay mixtapes for this song.
      [/api\.deezer\.com\/search\?q=track:"The Man"/, json('live/deezer-search-3.json')],
      [/api\.deezer\.com\/search\?q=The Man The Killers/, json('live/deezer-search-4.json')],
    ]);
    const resolver = new MusicResolver(new DeezerClient(f), new SpotifyMetaClient(f));
    const [item] = await resolver.resolve(`https://open.spotify.com/track/${THE_MAN}`);
    expect(item).toMatchObject({
      status: 'ok',
      track: { title: 'The Man', artist: 'The Killers' },
    });
  });

  it('expands a Spotify album / playlist link into its songs (ADR-013)', async () => {
    const moscowMule = {
      id: 77,
      title: 'Moscow Mule',
      duration: 246,
      preview: 'https://cdnt-preview.dzcdn.net/x.mp3',
      artist: { name: 'Bad Bunny' },
    };
    const f = fakeFetch([
      [
        /embed\/album\/3RQQmkQEvNCY4prGKE6oc5/,
        html('live/spotify-embed-album-3RQQmkQEvNCY4prGKE6oc5.html'),
      ],
      [/api\.deezer\.com\/search.*Moscow Mule/, () => Response.json({ data: [moscowMule] })],
      [/api\.deezer\.com\/search.*Me Porto Bonito/, () => Promise.reject(new Error('boom'))],
      [/api\.deezer\.com\/search/, json('deezer/search-empty.json')],
    ]);
    const resolver = new MusicResolver(
      new DeezerClient(f, { retryDelayMs: 1 }),
      new SpotifyMetaClient(f),
    );
    const items = await resolver.resolve(
      'https://open.spotify.com/album/3RQQmkQEvNCY4prGKE6oc5?si=abc\nhttps://open.spotify.com/artist/4q3ewBCX7sLwd24euuV69X',
    );
    expect(items).toHaveLength(24);
    expect(items[0]).toMatchObject({
      input: 'https://open.spotify.com/track/6Xom58OOXk2SoU711L2IXO',
      source: 'spotify_playlist',
      status: 'ok',
      track: { deezerId: 77 },
      hint: { title: 'Moscow Mule', artist: 'Bad Bunny' },
    });
    // One song failing does not take the whole album down.
    const failed = items.find((i) => i.hint?.title === 'Me Porto Bonito');
    expect(failed).toMatchObject({ status: 'invalid', reason: 'fetch_failed' });
    expect(items.filter((i) => i.status === 'not_found')).toHaveLength(21);
    expect(items[23]).toMatchObject({ status: 'invalid', reason: 'spotify_artist' });
    // No per-track Spotify request: the embed page already had titles and artists.
    expect(f.calls.filter((u) => u.includes('open.spotify.com'))).toHaveLength(1);
  });

  it('counts the same Deezer song once even when two links reach it', async () => {
    const { resolver } = makeResolver();
    const items = await resolver.resolve(
      `https://open.spotify.com/track/${DESPACITO}\nhttps://www.deezer.com/track/1001`,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ status: 'ok', track: { deezerId: 1001 } });
  });

  it('Spotify playlists, unknown links, failures and searches', async () => {
    const { resolver } = makeResolver();
    const items = await resolver.resolve(
      [
        'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
        'https://www.youtube.com/watch?v=kJQP7kiw5Fk',
        `https://open.spotify.com/track/${BROKEN}`,
        'despacito fonsi',
        'zzz qqq',
      ].join('\n'),
    );
    expect(items.map((i) => [i.status, i.reason ?? null])).toEqual([
      ['invalid', 'spotify_playlist'],
      ['invalid', 'unsupported_link'],
      ['invalid', 'fetch_failed'],
      ['ambiguous', null],
      ['not_found', null],
    ]);
    expect(items[3]?.candidates).toHaveLength(3);
  });

  it('builds engine tracks from fresh Deezer metadata (aliases from title_short)', async () => {
    const { resolver } = makeResolver();
    const tracks = await resolver.getEngineTracks([1001, 2001, 1001]);
    expect(tracks).toEqual([
      expect.objectContaining({
        id: '1001',
        title: 'Despacito (Featuring Daddy Yankee)',
        aliases: [],
        artist: 'Luis Fonsi',
      }),
    ]);
    expect(
      toEngineTrack({
        id: 5,
        title: 'Song - Remastered',
        title_short: 'Tema',
        artist: { name: 'X' },
      }).aliases,
    ).toEqual(['Tema']);
  });

  it('prefers the original over remixes/covers', () => {
    const meta = { title: 'Despacito', artist: 'Luis Fonsi', durationS: null };
    const base = { id: 1, artist: { name: 'Luis Fonsi' } };
    expect(scoreCandidate(meta, { ...base, title: 'Despacito' })).toBeGreaterThan(
      scoreCandidate(meta, { ...base, title: 'Despacito (Remix)' }),
    );
  });
});

describe('DeezerClient', () => {
  it('retries the quota error with backoff', async () => {
    let n = 0;
    const f = fakeFetch([
      [
        /search/,
        () =>
          n++ === 0 ? json('deezer/error-quota.json')() : json('deezer/search-despacito.json')(),
      ],
    ]);
    const client = new DeezerClient(f, { retryDelayMs: 1 });
    expect(await client.search('despacito')).toHaveLength(3);
    expect(f.calls).toHaveLength(2);
  });

  it('caches searches', async () => {
    const f = fakeFetch([[/search/, json('deezer/search-despacito.json')]]);
    const client = new DeezerClient(f);
    await client.search('despacito');
    await client.search('despacito');
    expect(f.calls).toHaveLength(1);
  });

  it('throttles with one shared reservoir', async () => {
    const f = fakeFetch([[/track/, json('deezer/track-1001.json')]]);
    const client = new DeezerClient(f, { reservoir: 2, intervalMs: 300 });
    const t0 = Date.now();
    await Promise.all([client.getTrack(1), client.getTrack(2), client.getTrack(3)]);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(200);
  });

  it('gives up after repeated quota errors and surfaces http errors', async () => {
    const quota = new DeezerClient(fakeFetch([[/./, json('deezer/error-quota.json')]]), {
      retryDelayMs: 1,
    });
    await expect(quota.getTrack(1)).rejects.toThrow('quota');
    const down = new DeezerClient(fakeFetch([[/./, () => new Response('x', { status: 500 })]]));
    await expect(down.getTrack(1)).rejects.toThrow('500');
  });
});

describe('audio tokens (SPEC §8.2)', () => {
  it('are opaque, single use and expire', () => {
    let now = 0;
    const store = new AudioTokenStore(90_000, () => now);
    const a = store.issue(1001);
    expect(a).toMatch(/^[A-Za-z0-9_-]{24}$/);
    expect(a).not.toContain('1001');
    expect(store.consume(a)).toBe(1001);
    expect(store.consume(a)).toBeNull();
    const b = store.issue(7);
    now = 90_001;
    expect(store.consume(b)).toBeNull();
  });

  it('fixture audio is a valid WAV, different per track', () => {
    const a = generateMelodyWav(1, 2);
    const b = generateMelodyWav(2, 2);
    expect(Buffer.from(a.slice(0, 4)).toString()).toBe('RIFF');
    expect(Buffer.from(a.slice(8, 12)).toString()).toBe('WAVE');
    expect(a.byteLength).toBe(44 + 2 * 16000 * 2);
    expect(Buffer.compare(Buffer.from(a), Buffer.from(b))).not.toBe(0);
  });
});

describe('M2 acceptance (fixtures): 20 Spotify links', () => {
  it('resolves ≥ 85 % automatically, the rest asks "¿Es esta?"', async () => {
    const resolver = new MusicResolver(new FixtureDeezer(), new FixtureSpotify());
    const links = Array.from(
      { length: 20 },
      (_, i) => `https://open.spotify.com/track/${fixtureSpotifyId(i)}?si=x`,
    );
    const items = await resolver.resolve(links.join('\n'));
    const ok = items.filter((i) => i.status === 'ok');
    expect(items).toHaveLength(20);
    expect(ok.length / items.length).toBeGreaterThanOrEqual(0.85);
    expect(items.every((i) => i.status === 'ok' || i.status === 'ambiguous')).toBe(true);
    for (const [i, item] of items.entries()) {
      if (item.status === 'ok') expect(item.track?.deezerId).toBe(FIXTURE_TRACKS[i]?.id);
    }
  });
});
