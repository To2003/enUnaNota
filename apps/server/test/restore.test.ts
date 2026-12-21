import { afterEach, describe, expect, it } from 'vitest';
import { buildServer, type LaSacoServer } from '../src/app';
import { loadConfig } from '../src/config';
import { FIXTURE_TRACKS } from '../src/music/fixtures';
import { connect } from './realtime-helpers';

/**
 * ADR-012: the host can rebuild a room lost in a server restart under the same code, because the
 * host token is derived from the code with ROOM_SECRET (which survives the restart).
 */
const ids = FIXTURE_TRACKS.slice(0, 4).map((t) => t.id);
const servers: LaSacoServer[] = [];
const clients: Array<ReturnType<typeof connect>> = [];

async function start(secret?: string) {
  const env = { NODE_ENV: 'test', MUSIC_FIXTURES: '1', ...(secret ? { ROOM_SECRET: secret } : {}) };
  const server = await buildServer({ ...loadConfig(env), host: '127.0.0.1' });
  const port = await server.listen(0);
  servers.push(server);
  return { server, port };
}

function client(port: number) {
  const c = connect(port);
  clients.push(c);
  return c;
}

async function create(port: number, restore?: { code: string; hostToken: string }) {
  const ack = await client(port)
    .timeout(5000)
    .emitWithAck('room:create', {
      settings: { songCount: 3 },
      source: { type: 'tracks', deezerIds: ids },
      ...(restore ? { restore } : {}),
    });
  if (!ack.ok) throw new Error(ack.code);
  return ack;
}

afterEach(async () => {
  for (const c of clients.splice(0)) c.close();
  for (const s of servers.splice(0)) await s.close();
});

describe('rebuild a room after a server restart (ADR-012)', () => {
  it('takes the same code back with the host token and players get in again', async () => {
    const before = await start('a-shared-secret-for-tests');
    const first = await create(before.port);
    const ana = client(before.port);
    expect(
      await ana
        .timeout(5000)
        .emitWithAck('room:join', { code: first.code, role: 'player', displayName: 'Ana' }),
    ).toMatchObject({ ok: true });
    await before.server.close();
    servers.length = 0;

    // "Restart": a new process with the same secret knows nothing about the room.
    const after = await start('a-shared-secret-for-tests');
    const lost = client(after.port);
    expect(
      await lost
        .timeout(5000)
        .emitWithAck('room:join', { code: first.code, role: 'player', displayName: 'Ana' }),
    ).toMatchObject({ ok: false, code: 'ROOM_NOT_FOUND' });

    const rebuilt = await create(after.port, { code: first.code, hostToken: first.hostToken });
    expect(rebuilt).toMatchObject({ code: first.code, hostToken: first.hostToken, trackCount: 4 });

    // The player's phone retries with the same name and is back in the lobby.
    expect(
      await lost
        .timeout(5000)
        .emitWithAck('room:join', { code: first.code, role: 'player', displayName: 'Ana' }),
    ).toMatchObject({ ok: true, isHost: false });
    // The host token still makes the Screen the host.
    const screen = client(after.port);
    expect(
      await screen.timeout(5000).emitWithAck('room:join', {
        code: first.code,
        role: 'screen',
        hostToken: first.hostToken,
      }),
    ).toMatchObject({ ok: true, isHost: true });
  });

  it('never hands a code to someone without its host token', async () => {
    const { port, server } = await start('another-secret');
    const first = await create(port);
    const room = server.rooms.get(first.code)!;
    room.destroy();
    server.rooms.rooms.delete(first.code);

    const forged = await create(port, { code: first.code, hostToken: 'x'.repeat(32) });
    expect(forged.code).not.toBe(first.code);
    const other = await create(port, { code: forged.code, hostToken: first.hostToken });
    expect(other.code).not.toBe(forged.code);
  });

  it('with the room still alive it just points the host back to it', async () => {
    const { port, server } = await start('another-secret');
    const first = await create(port);
    const rooms = server.rooms.rooms.size;
    const again = await create(port, { code: first.code, hostToken: first.hostToken });
    expect(again).toMatchObject({ code: first.code, hostToken: first.hostToken });
    expect(server.rooms.rooms.size).toBe(rooms);
  });

  it('without ROOM_SECRET the token does not survive the restart: a new code is used', async () => {
    const before = await start();
    const first = await create(before.port);
    await before.server.close();
    servers.length = 0;
    const after = await start();
    const rebuilt = await create(after.port, { code: first.code, hostToken: first.hostToken });
    expect(rebuilt.code).not.toBe(first.code);
  });
});
