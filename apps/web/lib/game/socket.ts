'use client';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@lasaco/shared';
import { GAME_SERVER_URL } from '@/lib/env';
import { ClockSync } from '@/lib/time/clock';

export type GameClient = Socket<ServerToClientEvents, ClientToServerEvents>;

let socket: GameClient | null = null;
let clock: ClockSync | null = null;

/** One socket per tab, answers the server latency probes and keeps the clock in sync. */
export function getSocket(): { socket: GameClient; clock: ClockSync } {
  if (socket && clock) return { socket, clock };
  const s: GameClient = io(`${GAME_SERVER_URL}/game`, {
    transports: ['websocket'],
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });
  const c = new ClockSync((t0) => s.timeout(5000).emitWithAck('time:ping', { t0 }));
  s.on('time:probe', (_p, ack) => ack());
  s.on('connect', () => c.start());
  s.on('disconnect', () => c.stop());
  socket = s;
  clock = c;
  return { socket: s, clock: c };
}
