import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server as IOServer } from 'socket.io';
import { APP_NAME } from '@lasaco/shared';
import type { ServerConfig } from './config';

export interface LaSacoServer {
  listen(port?: number): Promise<number>;
  close(): Promise<void>;
}

export async function buildServer(config: ServerConfig): Promise<LaSacoServer> {
  const app = Fastify({ logger: { level: config.logLevel } });
  await app.register(cors, { origin: config.allowedOrigins });

  app.get('/health', async () => ({
    ok: true,
    app: APP_NAME,
    uptimeS: Math.round(process.uptime()),
  }));

  const io = new IOServer(app.server, { cors: { origin: config.allowedOrigins } });
  const game = io.of('/game');
  game.on('connection', (socket) => {
    socket.on('hello', (ack: unknown) => {
      if (typeof ack === 'function') ack({ ok: true, serverNow: Date.now() });
    });
  });

  return {
    async listen(port = config.port) {
      await app.listen({ port, host: config.host });
      const addr = app.server.address();
      return typeof addr === 'object' && addr ? addr.port : port;
    },
    async close() {
      io.close();
      await app.close();
    },
  };
}
