import { defineConfig, devices } from '@playwright/test';

/**
 * By default the suite starts (or reuses) the dev servers. Set E2E_BASE_URL to run it against an
 * already running deployment instead, e.g. the production Docker stack: E2E_BASE_URL=https://localhost
 */
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: './e2e',
  timeout: 180_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: external ?? 'http://localhost:5173',
    ignoreHTTPSErrors: !!external,
    trace: 'retain-on-failure',
    viewport: { width: 1360, height: 860 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 860 } } }],
  webServer: external
    ? undefined
    : [
        {
          command: 'npm run dev -w @pixel/server',
          url: 'http://localhost:3001/api/health',
          reuseExistingServer: true,
          env: { STORE: 'memory', JWT_SECRET: 'e2e-secret', DISABLE_HTTP_RATE_LIMIT: '1', RECONNECT_GRACE_SECONDS: '30' },
          timeout: 60_000,
        },
        {
          command: 'npm run dev -w @pixel/client',
          url: 'http://localhost:5173',
          reuseExistingServer: true,
          timeout: 60_000,
        },
      ],
});
