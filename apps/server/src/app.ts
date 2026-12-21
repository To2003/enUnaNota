import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server as IOServer } from 'socket.io';
import { APP_NAME } from '@lasaco/shared';
import type { ServerConfig } from './config';
import { createMusic, type MusicService } from './music';
import { registerMusicRoutes } from './http/music-routes';
import { RoomManager } from './rooms/RoomManager';
import { registerGameHandlers } from './rooms/handlers';
import type { ClientToServerEvents, EngineConfig, ServerToClientEvents } from '@lasaco/shared';

export interface LaSacoServer {
  inject: ReturnType<typeof Fastify>['inject'];
  rooms: RoomManager;
  listen(port?: number): Promise<number>;
  close(): Promise<void>;
}

export interface ServerDeps {
  music?: MusicService;
  engineConfig?: Partial<EngineConfig>;
  probeIntervalMs?: number;
  requireScreen?: boolean;
}

export async function buildServer(
  config: ServerConfig,
  deps: ServerDeps = {},
): Promise<LaSacoServer> {
  const app = Fastify({
    logger: { level: config.logLevel },
    trustProxy: true,
    bodyLimit: 256 * 1024,
  });
  const music = deps.music ?? createMusic(config);
  await app.register(cors, { origin: config.allowedOrigins });

  registerMusicRoutes(app, music);

  app.get('/health', async () => ({
    ok: true,
    app: APP_NAME,
    uptimeS: Math.round(process.uptime()),
  }));

  const io = new IOServer<ClientToServerEvents, ServerToClientEvents>(app.server, {
    cors: { origin: config.allowedOrigins },
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });
  const game = io.of('/game');
  const rooms = new RoomManager(game, music.tokens, app.log, deps.engineConfig, config.roomSecret);
  if (!config.roomSecretFromEnv && process.env.NODE_ENV === 'production')
    app.log.warn('ROOM_SECRET is not set: hosts cannot rebuild their rooms after a restart');
  registerGameHandlers(game, rooms, music, app.log, {
    probeIntervalMs: deps.probeIntervalMs ?? 2000,
    requireScreen: deps.requireScreen ?? true,
  });

  return {
    inject: app.inject.bind(app),
    rooms,
    async listen(port = config.port) {
      await app.listen({ port, host: config.host });
      const addr = app.server.address();
      return typeof addr === 'object' && addr ? addr.port : port;
    },
    async close() {
      rooms.close();
      io.close();
      await app.close();
    },
  };
}
