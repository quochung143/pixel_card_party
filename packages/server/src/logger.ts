/* Minimal structured logger. Silenced when LOG_LEVEL=silent (tests). */
const level = process.env.LOG_LEVEL ?? 'info';
const order = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 } as const;
const threshold = order[level as keyof typeof order] ?? 1;

function out(l: keyof typeof order, msg: string, extra?: unknown) {
  if (order[l] < threshold) return;
  const line = `${new Date().toISOString()} ${l.toUpperCase().padEnd(5)} ${msg}`;
  const fn = l === 'error' ? console.error : l === 'warn' ? console.warn : console.log;
  if (extra !== undefined) fn(line, extra instanceof Error ? extra.stack : extra);
  else fn(line);
}

export const logger = {
  debug: (m: string, e?: unknown) => out('debug', m, e),
  info: (m: string, e?: unknown) => out('info', m, e),
  warn: (m: string, e?: unknown) => out('warn', m, e),
  error: (m: string, e?: unknown) => out('error', m, e),
};
