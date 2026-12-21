import { defineConfig, devices } from '@playwright/test';

// The QA audit, against the demo already running on :3000: no build, no server of its own.
export default defineConfig({
  testDir: '.',
  testMatch: ['audit.spec.ts', 'runtime.spec.ts'],
  timeout: 15 * 60_000,
  workers: 3,
  fullyParallel: true,
  reporter: 'list',
  use: { actionTimeout: 5000, baseURL: process.env.AUDIT_URL ?? 'http://localhost:3000', viewport: { width: 1440, height: 900 }, colorScheme: 'light' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
});
