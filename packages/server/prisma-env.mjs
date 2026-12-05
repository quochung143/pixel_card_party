// Runs the Prisma CLI with the repository's root .env loaded (Prisma itself only looks next to
// the schema/package), so `npm run db:migrate` works with the same .env as `npm run dev`.
// Variables already set in the environment win over the file.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const r = spawnSync('npx', ['prisma', ...process.argv.slice(2)], { stdio: 'inherit', shell: process.platform === 'win32' });
process.exit(r.status ?? 1);
