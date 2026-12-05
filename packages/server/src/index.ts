import { createApp } from './app';
import { loadConfig } from './config';
import { logger } from './logger';

async function main() {
  const config = loadConfig();
  const app = await createApp({ config });
  const port = await app.listen(config.port);
  logger.info(`PIXEL PARTY server listening on :${port} (store=${app.store.kind})`);

  const shutdown = async (sig: string) => {
    logger.info(`${sig} received, shutting down`);
    await app.close().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((e) => {
  logger.error('fatal startup error', e);
  process.exit(1);
});
