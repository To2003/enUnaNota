import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer, type LaSacoServer } from '../src/app';
import { loadConfig } from '../src/config';
import { FIXTURE_TRACKS } from '../src/music/fixtures';
import { connect, sleep, waitFor } from './realtime-helpers';

/** ADR-014 end to end: "seguimos" after the reveal and the hum confirmation. */
let server: LaSacoServer;
let port: number;
const clients: Array<ReturnType<typeof connect>> = [];

beforeAll(async () => {
  server = await buildServer(
    { ...loadConfig({ NODE_ENV: 'test', MUSIC_FIXTURES: '1' }), host: '127.0.0.1' },
    { engineConfig: { introMs: 300, introMaxMs: 600, scoreboardMs: 300 }, probeIntervalMs: 100 },
  );
  port = await server.listen(0);
});

afterAll(async () => {
  for (const c of clients) c.close();
  await server.close();
});

async function joinPlayer(code: string, name: string) {
  const socket = connect(port);
  clients.push(socket);
  const ack = await socket
    .timeout(5000)
    .emitWithAck('room:join', { code, role: 'player', displayName: name });
  if (!ack.ok) throw new Error(ack.code);
  return { socket, playerId: ack.playerId!, seq: 0 };
}

async function untilAudible(observer: ReturnType<typeof connect>) {
  await waitFor(() => observer.last()?.phase === 'SNIPPET_PLAYING');
  await sleep(700);
}

describe('ADR-014: seguimos and hum confirmation', () => {
  it('moves on when everybody says "seguimos" and replays a round after a fake hum (ADR-014)', async () => {
    const host = connect(port);
    clients.push(host);
    const created = await host.timeout(5000).emitWithAck('room:create', {
      settings: { songCount: 3 },
      source: { type: 'tracks', deezerIds: FIXTURE_TRACKS.slice(0, 6).map((t) => t.id) },
    });
    if (!created.ok) throw new Error(created.code);
    const intros: number[] = [];
    host.on('round:intro', ({ round }) => {
      intros.push(round);
      host.emit('audio:loaded', { round });
    });
    await host.timeout(3000).emitWithAck('room:join', {
      code: created.code,
      role: 'screen',
      hostToken: created.hostToken,
    });
    const room = server.rooms.get(created.code)!;
    const ana = await joinPlayer(created.code, 'Ana');
    const beto = await joinPlayer(created.code, 'Beto');
    expect(await host.timeout(3000).emitWithAck('host:start', {})).toEqual({ ok: true });

    // Round 1: Ana types it right, the reveal waits for both players.
    await untilAudible(host);
    ana.socket.emit('buzz', { clientSeq: ++ana.seq });
    await waitFor(() => host.last()?.phase === 'ANSWERING');
    ana.socket.emit('answer:typed', { text: room.state.round!.track.title });
    await waitFor(() => host.last()?.phase === 'REVEAL');
    ana.socket.emit('round:ready');
    await waitFor(() => host.last()?.readyIds.length === 1);
    await sleep(300);
    expect(host.last()?.phase).toBe('REVEAL');
    beto.socket.emit('round:ready');
    await waitFor(() => host.last()?.round === 2);

    // Round 2: Beto hums, Ana approves the hum but then says it was not this song.
    await untilAudible(host);
    const firstSong = room.state.round!.track.id;
    beto.socket.emit('buzz', { clientSeq: ++beto.seq });
    await waitFor(() => host.last()?.phase === 'ANSWERING');
    beto.socket.emit('answer:hum');
    await waitFor(() => host.last()?.vote?.kind === 'hum');
    expect(host.last()?.vote?.answer).toBeUndefined();
    ana.socket.emit('vote:cast', { value: 'yes' });
    await waitFor(() => host.last()?.vote?.kind === 'hum_confirm');
    expect(host.last()?.vote?.answer?.title).toBe(room.state.round!.track.title);
    ana.socket.emit('vote:cast', { value: 'no' });
    await waitFor(() => room.state.round!.track.id !== firstSong);
    expect(intros.filter((r) => r === 2)).toHaveLength(2); // new audio for the same round
    await untilAudible(host);
    expect(host.last()).toMatchObject({ round: 2, totalRounds: 3 });
    expect(host.last()!.players.find((p) => p.id === beto.playerId)?.lockedReason).toBe('hum_fake');
  });
});
