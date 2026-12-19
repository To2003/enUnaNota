import net from 'node:net';
import { io as ioc, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, PublicRoomState, ServerToClientEvents } from '@lasaco/shared';

export type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

/** TCP proxy that delays every chunk by `delayMs` in each direction (one-way latency). */
export async function latencyProxy(targetPort: number, delayMs: number) {
  const sockets = new Set<net.Socket>();
  const server = net.createServer((client) => {
    const upstream = net.connect(targetPort, '127.0.0.1');
    sockets.add(client).add(upstream);
    const pipe = (from: net.Socket, to: net.Socket) =>
      from.on('data', (chunk) => setTimeout(() => to.destroyed || to.write(chunk), delayMs));
    pipe(client, upstream);
    pipe(upstream, client);
    const close = () => {
      setTimeout(() => {
        client.destroy();
        upstream.destroy();
      }, delayMs);
    };
    client.on('close', close).on('error', close);
    upstream.on('close', close).on('error', close);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as net.AddressInfo).port;
  return {
    port,
    close: () =>
      new Promise<void>((r) => {
        for (const s of sockets) s.destroy();
        server.close(() => r());
      }),
  };
}

/** A socket.io client that answers latency probes and keeps the latest snapshot. */
export function connect(port: number): Client & { last: () => PublicRoomState | null } {
  const socket = ioc(`http://127.0.0.1:${port}/game`, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
  }) as Client & { last: () => PublicRoomState | null };
  let snapshot: PublicRoomState | null = null;
  socket.on('room:snapshot', (s) => {
    snapshot = s;
  });
  socket.on('time:probe', (_p, ack) => ack());
  socket.last = () => snapshot;
  return socket;
}

export function waitFor<T>(fn: () => T | null | undefined | false, timeoutMs = 10_000): Promise<T> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = () => {
      const v = fn();
      if (v) return resolve(v);
      if (Date.now() - t0 > timeoutMs) return reject(new Error('waitFor timed out'));
      setTimeout(tick, 10);
    };
    tick();
  });
}

export function once<E extends keyof ServerToClientEvents>(
  socket: Client,
  event: E,
  timeoutMs = 10_000,
) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`no ${String(event)}`)), timeoutMs);
    socket.once(
      event as never,
      ((payload: Parameters<ServerToClientEvents[E]>[0]) => {
        clearTimeout(t);
        resolve(payload);
      }) as never,
    );
  });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
