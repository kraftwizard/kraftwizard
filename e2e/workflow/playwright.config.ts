import { defineConfig, devices } from '@playwright/test';
import { resolve } from 'node:path';

/**
 * The workflow editor in a real browser (G-26): editing on the canvas with a
 * real mouse, a dry test run, saving, and axe in both themes.
 *
 * A config of its own rather than a project of the forms one: Playwright
 * starts every `webServer` of a config for any run, so sharing one would
 * build the forms demo to test the workflow editor, and the other way round.
 *
 * The fixture page is a production Vite build of the packages' sources, and
 * the server command builds the two stylesheets the editor's CSS needs first,
 * so a run needs no `npm run build`: `npm ci` and a Chromium are enough.
 * A production build rather than `vite dev`: dev mode optimises dependencies
 * on the first visit and reloads the page, which a test sees as a flake.
 */
const SDK = resolve(__dirname, '../..');
const PORT = 4191;
const CONFIG = 'e2e/workflow/fixture/vite.config.mts';
const WIDE = { width: 1440, height: 900 };
const MOBILE = 'mobile.spec.ts';
/** Every browser, not only Chromium: CI runs them all; locally, `E2E_BROWSERS=all`. */
const ALL_BROWSERS = !!process.env.CI || process.env.E2E_BROWSERS === 'all';

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: resolve(SDK, 'test-results/workflow'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // As the forms config: one retry for its trace, and a pass on the retry fails the run.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never', outputFolder: resolve(SDK, 'playwright-report/workflow') }]] : 'list',

  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    contextOptions: { reducedMotion: 'no-preference' },
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  // Desktop ones wide enough that the step library and the inspector both show beside the canvas.
  // Chromium locally; every engine and two phones in CI, or with E2E_BROWSERS=all (QA-01).
  projects: [
    // The phones run mobile.spec.ts, and the desktops everything else: the other specs are written for the desktop layout.
    { name: 'workflow-chromium', testIgnore: MOBILE, use: { ...devices['Desktop Chrome'], viewport: WIDE } },
    ...(ALL_BROWSERS
      ? [
          { name: 'workflow-firefox', testIgnore: MOBILE, use: { ...devices['Desktop Firefox'], viewport: WIDE } },
          { name: 'workflow-webkit', testIgnore: MOBILE, use: { ...devices['Desktop Safari'], viewport: WIDE } },
          { name: 'workflow-mobile-pixel', testMatch: MOBILE, use: { ...devices['Pixel 7'] } },
          { name: 'workflow-mobile-iphone', testMatch: MOBILE, use: { ...devices['iPhone 14'] } },
        ]
      : []),
  ],

  webServer: {
    command: [
      // The forms components' stylesheet, then the editor's, which includes it.
      'npm run build:css -w @kraftwizard/forms-components',
      'node packages/workflow-builder/scripts/build-css.mjs',
      `npx vite build --config ${CONFIG}`,
      `npx vite preview --config ${CONFIG}`,
    ].join(' && '),
    cwd: SDK,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
