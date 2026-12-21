export interface ServerConfig {
  port: number;
  host: string;
  allowedOrigins: string[];
  /** Serve fake tracks + generated audio instead of calling Deezer/Spotify. */
  musicFixtures: boolean;
  logLevel: string;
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
  };
}
