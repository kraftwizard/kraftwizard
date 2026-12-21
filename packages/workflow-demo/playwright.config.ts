import { defineConfig, devices } from '@playwright/test';

/**
 * The Workflow site in a real browser: axe on every route, light and dark,
 * with every default rule on — colour contrast included, which jsdom can't
 * compute. A config of its own, as the workflow editor's is
 * (e2e/workflow/playwright.config.ts): Playwright starts every `webServer`
 * of a config for any run, so sharing the forms config would build both
 * sites to test one.
 *
 * Against the production build, not `next dev`: dev mode compiles each route
 * on its first visit, which a test sees as a flake.
 */
const PORT = 4189;
const WIDE = { width: 1440, height: 900 };
/** Every browser, not only Chromium: CI runs them all; locally, `E2E_BROWSERS=all`. */
const ALL_BROWSERS = !!process.env.CI || process.env.E2E_BROWSERS === 'all';

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.ts',
  outputDir: '../../test-results/workflow-site',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // As the forms config: one retry for its trace, and a pass on the retry fails the run.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: '../../playwright-report/workflow-site' }]] : 'list',

  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    // No transitions, so axe reads every colour at rest, and the sections that fade in are in.
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  // Chromium locally; every engine and two phones in CI, or with E2E_BROWSERS=all (QA-01).
  // The phones run the whole spec: the site is checked at a phone's width as on a desktop.
  projects: [
    { name: 'workflow-site-chromium', use: { ...devices['Desktop Chrome'], viewport: WIDE } },
    ...(ALL_BROWSERS
      ? [
          { name: 'workflow-site-firefox', use: { ...devices['Desktop Firefox'], viewport: WIDE } },
          { name: 'workflow-site-webkit', use: { ...devices['Desktop Safari'], viewport: WIDE } },
          { name: 'workflow-site-mobile-pixel', use: { ...devices['Pixel 7'] } },
          { name: 'workflow-site-mobile-iphone', use: { ...devices['iPhone 14'] } },
        ]
      : []),
  ],

  webServer: {
    command: `npm run build && npx next start --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
