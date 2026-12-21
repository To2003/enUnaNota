import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as ioc } from 'socket.io-client';
import { buildServer, type LaSacoServer } from '../src/app';
import { loadConfig } from '../src/config';

let server: LaSacoServer;
let port: number;

beforeAll(async () => {
  server = await buildServer({ ...loadConfig({ NODE_ENV: 'test' }), host: '127.0.0.1' });
  port = await server.listen(0);
});
afterAll(() => server.close());

describe('M0 skeleton', () => {
  it('GET /health answers ok', async () => {
    const res = await fetch(`http://127.0.0.1:${port}/health`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, app: 'LaSaco' });
  });

  it('socket on /game answers hello', async () => {
    const socket = ioc(`http://127.0.0.1:${port}/game`, { transports: ['websocket'] });
    const res = await socket.timeout(2000).emitWithAck('hello');
    expect(res).toMatchObject({ ok: true });
    socket.close();
  });
});
