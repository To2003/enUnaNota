import { randomBytes } from 'node:crypto';

export interface ServerConfig {
  port: number;
  host: string;
  allowedOrigins: string[];
  /** Serve fake tracks + generated audio instead of calling Deezer/Spotify. */
  musicFixtures: boolean;
  logLevel: string;
  /**
   * Signs host tokens so the host can rebuild a room with the same code after a server restart
   * (ADR-012). Without ROOM_SECRET a random one is used and that only works until the restart.
   */
  roomSecret: string;
  roomSecretFromEnv: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  return {
    port: Number(env.PORT ?? 4000),
    host: env.HOST ?? '0.0.0.0',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    musicFixtures: env.MUSIC_FIXTURES === '1',
    logLevel: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
    roomSecret: env.ROOM_SECRET || randomBytes(32).toString('hex'),
    roomSecretFromEnv: !!env.ROOM_SECRET,
  };
}
