export interface AppConfig {
  port: number;
  store: 'prisma' | 'memory';
  jwtSecret: string;
  clientOrigins: string[];
  redisUrl: string | null;
  reconnectGraceSeconds: number;
  turnTimeScale: number;
  production: boolean;
  /** disable HTTP auth rate limiting (tests) */
  disableHttpRateLimit: boolean;
  /** built client to serve from the same origin (single-service hosting such as Render) */
  staticDir: string | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const production = env.NODE_ENV === 'production';
  const jwtSecret = env.JWT_SECRET ?? (production ? '' : 'dev-secret-change-me');
  if (production && (!jwtSecret || jwtSecret.length < 24 || jwtSecret.includes('change-me'))) {
    throw new Error('JWT_SECRET must be set to a long random value in production');
  }
  return {
    port: Number(env.PORT ?? 3001),
    store: env.STORE === 'memory' ? 'memory' : 'prisma',
    jwtSecret,
    clientOrigins: (env.CLIENT_ORIGIN ?? 'http://localhost:5173')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    redisUrl: env.REDIS_URL ? env.REDIS_URL : null,
    reconnectGraceSeconds: Number(env.RECONNECT_GRACE_SECONDS ?? 90),
    turnTimeScale: Number(env.TURN_TIME_SCALE ?? 1),
    production,
    disableHttpRateLimit: env.DISABLE_HTTP_RATE_LIMIT === '1',
    staticDir: env.STATIC_DIR ? env.STATIC_DIR : null,
  };
}
