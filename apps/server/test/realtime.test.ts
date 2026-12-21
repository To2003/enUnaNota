import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildServer, type LaSacoServer } from '../src/app';
import { loadConfig } from '../src/config';
import { FIXTURE_TRACKS } from '../src/music/fixtures';
import { connect, latencyProxy, once, sleep, waitFor } from './realtime-helpers';

type Client = ReturnType<typeof connect>;

/**
 * M3 acceptance: 4 clients with injected one-way latencies of 20/80/150/300 ms. The one that
 * pressed first in real time wins (up to the 150 ms compensation cap); reconnecting mid-round
 * keeps the score.
 */
const LATENCIES = [20, 80, 150, 300] as const;

let server: LaSacoServer;
let port: number;
const proxies: Array<{ close: () => Promise<void> }> = [];
const clients: Client[] = [];

beforeAll(async () => {
  server = await buildServer(
    { ...loadConfig({ NODE_ENV: 'test', MUSIC_FIXTURES: '1' }), host: '127.0.0.1' },
    { engineConfig: { introMs: 300, introMaxMs: 600, scoreboardMs: 300 }, probeIntervalMs: 100 },
  );
  port = await server.listen(0);
});

afterAll(async () => {
  for (const c of clients) c.close();
  for (const p of proxies) await p.close();
  await server.close();
});

async function setupRoom(songCount: number) {
  const host = connect(port);
  clients.push(host);
  const created = await host.timeout(5000).emitWithAck('room:create', {
    settings: { songCount, revealMs: 3000 },
    source: { type: 'tracks', deezerIds: FIXTURE_TRACKS.slice(0, songCount).map((t) => t.id) },
  });
  if (!created.ok) throw new Error(created.code);
  // The host's computer is the Screen: it "loads" the audio as soon as it gets the url.
  host.on('round:intro', ({ round, audioUrl }) => {
    expect(audioUrl).toMatch(/^\/audio\//);
    host.emit('audio:loaded', { round });
  });
  const screenJoin = await host.timeout(5000).emitWithAck('room:join', {
    code: created.code,
    role: 'screen',
    hostToken: created.hostToken,
  });
  expect(screenJoin).toMatchObject({ ok: true, isHost: true, role: 'screen' });
  return { host, code: created.code };
}

async function joinPlayer(code: string, name: string, latency: number) {
  const proxy = await latencyProxy(port, latency);
  proxies.push(proxy);
  const socket = connect(proxy.port);
  clients.push(socket);
  const ack = await socket
    .timeout(5000)
    .emitWithAck('room:join', { code, role: 'player', displayName: name });
  if (!ack.ok) throw new Error(ack.code);
  return {
    socket,
    playerId: ack.playerId!,
    playerToken: ack.playerToken!,
    latency,
    seq: 0,
    proxyPort: proxy.port,
  };
}

type Player = Awaited<ReturnType<typeof joinPlayer>>;

async function untilAudible(observer: Client) {
  await waitFor(() => observer.last()?.phase === 'SNIPPET_PLAYING');
  await sleep(700); // > 400 ms lead: the snippet is sounding
}

/** Each player presses at T0 + offset (real time); returns the buzz winner. */
async function race(host: Client, players: Player[], offsets: Array<number | null>) {
  const won = once(host, 'buzz:won');
  offsets.forEach((offset, i) => {
    const p = players[i]!;
    if (offset === null) return;
    setTimeout(() => p.socket.emit('buzz', { clientSeq: ++p.seq }), offset);
  });
  return (await won).playerId;
}

async function nextRound(host: Client, round: number) {
  await host.timeout(3000).emitWithAck('host:skip', {});
  await waitFor(() => host.last()?.phase === 'REVEAL');
  await host.timeout(3000).emitWithAck('host:next', {});
  await host.timeout(3000).emitWithAck('host:next', {});
  await waitFor(() => host.last()?.round === round);
}

describe('M3 realtime: fair buzzer with injected latency', () => {
  it('estimates latency, picks the earliest real press and survives a reconnection', async () => {
    const { host, code } = await setupRoom(5);
    const names = ['Veinte', 'Ochenta', 'Cientocincuenta', 'Trescientos'];
    const players: Player[] = [];
    for (const [i, l] of LATENCIES.entries()) players.push(await joinPlayer(code, names[i]!, l));
    const [p20, p80, p150, p300] = players as [Player, Player, Player, Player];

    // Let the server-side probes converge.
    const room = server.rooms.get(code)!;
    await waitFor(
      () => [...room.members.values()].every((m) => m.role === 'screen' || m.latency.samples >= 6),
      8000,
    );
    const estimate = (p: Player) =>
      [...room.members.values()].find((m) => m.playerId === p.playerId)!.latency.latencyMs;
    for (const p of players) expect(Math.abs(estimate(p) - p.latency)).toBeLessThan(25);

    expect(await host.timeout(3000).emitWithAck('host:start', {})).toEqual({ ok: true });

    // Round 1 — the 150 ms player presses first; faster connections press 45–90 ms later.
    await untilAudible(host);
    expect(await race(host, players, [90, 45, 0, 60])).toBe(p150.playerId);

    // It answers right → 3 points.
    const title = room.state.round!.track.title;
    p150.socket.emit('answer:typed', { text: title });
    await waitFor(() => host.last()?.phase === 'REVEAL');
    expect(host.last()!.players.find((p) => p.id === p150.playerId)!.score).toBe(3);
    await host.timeout(3000).emitWithAck('host:next', {});
    await host.timeout(3000).emitWithAck('host:next', {});
    await waitFor(() => host.last()?.round === 2);

    // Round 2 — the 300 ms player wins when it pressed > 150 ms earlier than everyone.
    await untilAudible(host);
    expect(await race(host, players, [200, 230, 260, 0])).toBe(p300.playerId);
    await nextRound(host, 3);

    // Round 3 — 80 ms player first, 20 ms and 150 ms players right behind.
    await untilAudible(host);
    expect(await race(host, players, [60, 0, 45, null])).toBe(p80.playerId);
    await nextRound(host, 4);

    // Round 4 — documented cap: 300 ms of latency is only compensated up to 150 ms.
    await untilAudible(host);
    expect(await race(host, players, [80, null, null, 0])).toBe(p20.playerId);

    // Reconnection mid-round keeps the score (SPEC §11.3, CU-23).
    p150.socket.close();
    await waitFor(
      () => host.last()!.players.find((p) => p.id === p150.playerId)!.connected === false,
    );
    const again = connect(p150.proxyPort);
    clients.push(again);
    const ack = await again
      .timeout(5000)
      .emitWithAck('room:join', { code, role: 'player', playerToken: p150.playerToken });
    expect(ack).toMatchObject({ ok: true, playerId: p150.playerId });
    if (!ack.ok) return;
    expect(ack.snapshot.round).toBe(4);
    expect(ack.snapshot.players.find((p: { id: string }) => p.id === p150.playerId)).toMatchObject({
      score: 3,
      connected: true,
    });
    expect(ack.snapshot.players).toHaveLength(4);
  });
});

describe('room lifecycle', () => {
  it('validates payloads, names, host rights and the Screen requirement', async () => {
    const { host, code } = await setupRoom(3);
    const p = connect(port);
    clients.push(p);
    const bad = await p
      .timeout(3000)
      .emitWithAck('room:join', { code: 'nope', role: 'player' } as never);
    expect(bad).toMatchObject({ ok: false, code: 'BAD_PAYLOAD' });
    expect(
      await p
        .timeout(3000)
        .emitWithAck('room:join', { code: 'ZZZZZZ', role: 'player', displayName: 'Ana' }),
    ).toMatchObject({ code: 'ROOM_NOT_FOUND' });
    expect(
      await p
        .timeout(3000)
        .emitWithAck('room:join', { code, role: 'player', displayName: 'pelotudo' }),
    ).toMatchObject({ code: 'BAD_NAME' });
    const ok = await p
      .timeout(3000)
      .emitWithAck('room:join', { code, role: 'player', displayName: 'Ana' });
    expect(ok).toMatchObject({ ok: true, isHost: false });
    expect(await p.timeout(3000).emitWithAck('host:start', {})).toMatchObject({
      ok: false,
      code: 'NOT_HOST',
    });
    // Players can add their own songs in the lobby (they get locked on them).
    expect(
      await p.timeout(5000).emitWithAck('room:add_tracks', { deezerIds: [FIXTURE_TRACKS[10]!.id] }),
    ).toEqual({ ok: true });
    await waitFor(() => host.last()?.trackCount === 4);

    // Kick removes the player and blocks the token.
    const k = connect(port);
    clients.push(k);
    const kAck = await k
      .timeout(3000)
      .emitWithAck('room:join', { code, role: 'player', displayName: 'Kiki' });
    if (!kAck.ok) throw new Error('join');
    const kicked = once(k, 'error');
    expect(await host.timeout(3000).emitWithAck('host:kick', { playerId: kAck.playerId! })).toEqual(
      { ok: true },
    );
    expect(await kicked).toMatchObject({ code: 'KICKED' });
    expect(
      await k
        .timeout(3000)
        .emitWithAck('room:join', { code, role: 'player', playerToken: kAck.playerToken! }),
    ).toMatchObject({ code: 'KICKED' });
  });

  it('rejoins by name when the token is lost: no duplicates, back mid-game (ADR-010)', async () => {
    const { host, code } = await setupRoom(3);
    const juli = await joinPlayer(code, 'Juli', 0);
    const tomi = await joinPlayer(code, 'Tomi', 0);

    // Same name while connected → refused, so two different people never share a place.
    const twin = connect(port);
    clients.push(twin);
    expect(
      await twin
        .timeout(3000)
        .emitWithAck('room:join', { code, role: 'player', displayName: 'juli ' }),
    ).toMatchObject({ ok: false, code: 'NAME_TAKEN' });

    // Lobby: Juli closes the tab and comes back from another browser (no token).
    juli.socket.close();
    await waitFor(
      () => host.last()!.players.find((p) => p.id === juli.playerId)?.connected === false,
    );
    const back = await twin
      .timeout(3000)
      .emitWithAck('room:join', { code, role: 'player', displayName: 'Júli' });
    expect(back).toMatchObject({ ok: true, playerId: juli.playerId });
    if (!back.ok) return;
    expect(back.playerToken).not.toBe(juli.playerToken);
    expect(back.snapshot.players).toHaveLength(2);
    // The old token no longer works.
    const stale = connect(port);
    clients.push(stale);
    const staleAck = await stale
      .timeout(3000)
      .emitWithAck('room:join', { code, role: 'player', playerToken: juli.playerToken });
    expect(staleAck).toMatchObject({ ok: false, code: 'BAD_NAME' });

    // Mid-game: Tomi drops and returns by name with his score; a new name is still refused.
    expect(await host.timeout(3000).emitWithAck('host:start', {})).toEqual({ ok: true });
    await untilAudible(host);
    tomi.socket.close();
    await waitFor(
      () => host.last()!.players.find((p) => p.id === tomi.playerId)?.connected === false,
    );
    const newcomer = connect(port);
    clients.push(newcomer);
    expect(
      await newcomer
        .timeout(3000)
        .emitWithAck('room:join', { code, role: 'player', displayName: 'Caro' }),
    ).toMatchObject({ ok: false, code: 'GAME_IN_PROGRESS' });
    const tomiBack = await newcomer
      .timeout(3000)
      .emitWithAck('room:join', { code, role: 'player', displayName: 'Tomi' });
    expect(tomiBack).toMatchObject({ ok: true, playerId: tomi.playerId });
    await waitFor(
      () => host.last()!.players.find((p) => p.id === tomi.playerId)?.connected === true,
    );
    expect(host.last()!.players).toHaveLength(2);
  });

  it('plays solo and rematches in the same room, with or without the songs heard (ADR-011)', async () => {
    const { host, code } = await setupRoom(3);
    const room = server.rooms.get(code)!;
    const sola = await joinPlayer(code, 'Sola', 0);
    expect(await host.timeout(3000).emitWithAck('host:start', {})).toEqual({ ok: true });
    for (const round of [1, 2, 3]) {
      await waitFor(() => host.last()?.round === round);
      await host.timeout(3000).emitWithAck('host:skip', {});
      await waitFor(() => host.last()?.phase === 'REVEAL');
      await host.timeout(3000).emitWithAck('host:next', {});
      await host.timeout(3000).emitWithAck('host:next', {});
    }
    await waitFor(() => host.last()?.phase === 'GAME_OVER');

    expect(await sola.socket.timeout(3000).emitWithAck('host:rematch', {})).toMatchObject({
      ok: false,
      code: 'NOT_HOST',
    });
    expect(await host.timeout(3000).emitWithAck('host:rematch', {})).toEqual({ ok: true });
    await waitFor(() => host.last()?.phase === 'LOBBY');
    expect(host.last()).toMatchObject({ round: 0, trackCount: 3, playedTrackCount: 3 });
    expect(host.last()!.players.map((p) => [p.id, p.score])).toEqual([[sola.playerId, 0]]);

    // Every song was heard: only "mix everything" can start until someone adds more.
    expect(await host.timeout(3000).emitWithAck('host:start', { skipPlayed: true })).toMatchObject({
      ok: false,
      code: 'NO_FRESH_TRACKS',
    });
    const fresh = FIXTURE_TRACKS[10]!.id;
    expect(
      await sola.socket.timeout(5000).emitWithAck('room:add_tracks', { deezerIds: [fresh] }),
    ).toEqual({ ok: true });
    await waitFor(() => host.last()?.trackCount === 4);
    expect(await host.timeout(3000).emitWithAck('host:start', { skipPlayed: true })).toEqual({
      ok: true,
    });
    expect(room.state.queue.map((t) => t.id)).toEqual([String(fresh)]);
  });

  it('needs a Screen in screen mode and never sends the title before the reveal', async () => {
    const host = connect(port);
    clients.push(host);
    const created = await host.timeout(5000).emitWithAck('room:create', {
      settings: { songCount: 3, revealMs: 3000 },
      source: { type: 'links', text: 'despacito luis fonsi\nhttps://www.deezer.com/track/900002' },
    });
    if (!created.ok) throw new Error(created.code);
    expect(created.trackCount).toBe(1); // searches are ambiguous: only the Deezer link is taken
    const a = await joinPlayer(created.code, 'Ana', 20);
    const b = await joinPlayer(created.code, 'Beto', 20);
    await host.timeout(3000).emitWithAck('room:join', {
      code: created.code,
      role: 'player',
      displayName: 'Host',
      hostToken: created.hostToken,
    });
    expect(await host.timeout(3000).emitWithAck('host:start', {})).toMatchObject({
      ok: false,
      code: 'NO_SCREEN',
    });

    const screen = connect(port);
    clients.push(screen);
    const seen: string[] = [];
    for (const c of [a.socket, b.socket])
      c.onAny((event, payload) => seen.push(`${event} ${JSON.stringify(payload)}`));
    screen.on('round:intro', ({ round }) => screen.emit('audio:loaded', { round }));
    await screen.timeout(3000).emitWithAck('room:join', { code: created.code, role: 'screen' });
    expect(await host.timeout(3000).emitWithAck('host:start', {})).toEqual({ ok: true });
    await untilAudible(screen);
    const playEvents = seen.filter((s) => s.startsWith('snippet:play'));
    expect(playEvents).toHaveLength(0); // players don't play audio in screen mode
    a.socket.emit('buzz', { clientSeq: 1 });
    await waitFor(() => screen.last()?.phase === 'ANSWERING');
    a.socket.emit('answer:typed', { text: 'cualquiera' });
    await waitFor(() => screen.last()?.phase === 'SNIPPET_PLAYING');
    const title = FIXTURE_TRACKS[1]!.title; // 900002 = Tusa
    expect(seen.some((s) => s.toLowerCase().includes(title.toLowerCase()))).toBe(false);
    await host.timeout(3000).emitWithAck('host:skip', {});
    await waitFor(() => seen.some((s) => s.startsWith('round:reveal') && s.includes(title)));
  });
});
