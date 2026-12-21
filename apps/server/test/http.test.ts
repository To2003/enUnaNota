import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer, type LaSacoServer } from '../src/app';
import { loadConfig } from '../src/config';
import { FIXTURE_TRACKS, fixtureSpotifyId } from '../src/music/fixtures';

let server: LaSacoServer;

beforeAll(async () => {
  server = await buildServer({
    ...loadConfig({ NODE_ENV: 'test', MUSIC_FIXTURES: '1' }),
    host: '127.0.0.1',
  });
});
afterAll(() => server.close());

describe('music HTTP API (SPEC §12)', () => {
  it('POST /resolve resolves links and searches', async () => {
    const res = await server.inject({
      method: 'POST',
      url: '/resolve',
      payload: {
        input: `https://open.spotify.com/track/${fixtureSpotifyId(0)}\nsoda stereo persiana`,
      },
    });
    expect(res.statusCode).toBe(200);
    const { items } = res.json() as { items: Array<{ status: string; track?: { title: string } }> };
    expect(items[0]).toMatchObject({ status: 'ok', track: { title: 'Despacito' } });
    expect(items[1]?.status).toBe('ambiguous');
  });

  it('POST /resolve validates the body', async () => {
    const res = await server.inject({ method: 'POST', url: '/resolve', payload: { input: '' } });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ code: 'BAD_PAYLOAD' });
  });

  it('POST /resolve/confirm returns the track (M2: no persistence yet)', async () => {
    const id = FIXTURE_TRACKS[1]!.id;
    const res = await server.inject({
      method: 'POST',
      url: '/resolve/confirm',
      payload: { deezerId: id },
    });
    expect(res.json()).toMatchObject({ track: { deezerId: id, title: 'Tusa' } });
    const missing = await server.inject({
      method: 'POST',
      url: '/resolve/confirm',
      payload: { deezerId: 1 },
    });
    expect(missing.statusCode).toBe(404);
  });

  it('preview tokens stream audio once with no-store', async () => {
    const prev = await server.inject({
      method: 'POST',
      url: '/resolve/preview',
      payload: { deezerId: FIXTURE_TRACKS[0]!.id },
    });
    const { audioUrl } = prev.json() as { audioUrl: string };
    expect(audioUrl).toMatch(/^\/audio\/[A-Za-z0-9_-]{24}$/);
    const audio = await server.inject({ method: 'GET', url: audioUrl });
    expect(audio.statusCode).toBe(200);
    expect(audio.headers['content-type']).toBe('audio/wav');
    expect(audio.headers['cache-control']).toBe('no-store');
    expect(audio.rawPayload.subarray(0, 4).toString()).toBe('RIFF');
    const again = await server.inject({ method: 'GET', url: audioUrl });
    expect(again.statusCode).toBe(404);
  });

  it('GET /packs is empty until M8', async () => {
    const res = await server.inject({ method: 'GET', url: '/packs' });
    expect(res.json()).toEqual({ packs: [] });
  });
});
