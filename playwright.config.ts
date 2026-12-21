import { defineConfig, devices } from '@playwright/test';

/**
 * One browser, one purpose: prove that a real mouse drag works.
 *
 * Everything else about the builder is covered by unit tests — the store
 * reducers are pure, and the keyboard sensor path is deterministic in jsdom.
 * What neither can cover is @dnd-kit's coordinate model, which depends on real
 * layout, real pointer events with real deltas, and `getBoundingClientRect`
 * returning something other than zeros. Simulating that in jsdom produces a
 * test that passes while the feature is broken, which is worse than no test.
 */
/** Every browser, not only Chromium: CI runs them all; locally, `E2E_BROWSERS=all`. */
const ALL_BROWSERS = !!process.env.CI || process.env.E2E_BROWSERS === 'all';
const PHONE_SPECS = ['a11y.spec.ts', 'a11y-states.spec.ts', 'worksheet.spec.ts'];

export default defineConfig({
  testDir: './e2e',
  // The workflow editor's specs have their own config and server: `npm run e2e:workflow`.
  // The QA audit runs on its own, against a running demo: e2e/qa-audit/audit.config.ts.
  testIgnore: ['workflow/**', 'qa-audit/**'],
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry, for the trace it records — and a test that passes only on its
  // retry fails the run: two retries hid flaky tests as green.
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: !!process.env.CI,
  workers: process.env.CI ? 1 : undefined,
  // The HTML report as well in CI: the `github` reporter alone wrote no
  // playwright-report/, so the failure upload had nothing to upload.
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',

  use: {
    baseURL: 'http://localhost:3100',
    // Pinned, so a run reads the same wherever it runs.
    locale: 'en-US',
    timezoneId: 'UTC',
    colorScheme: 'light',
    contextOptions: { reducedMotion: 'no-preference' },
    // Only on a failure — a video of every green run is noise nobody watches.
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  // Chromium locally; every engine and two phones in CI, or with E2E_BROWSERS=all (QA-01).
  // The phones run the accessibility specs; the others drive the designer's desktop layout,
  // and narrow.spec.ts covers its narrow one.
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    ...(ALL_BROWSERS
      ? [
          { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
          { name: 'webkit', use: { ...devices['Desktop Safari'] } },
          { name: 'mobile-pixel', testMatch: PHONE_SPECS, use: { ...devices['Pixel 7'] } },
          { name: 'mobile-iphone', testMatch: PHONE_SPECS, use: { ...devices['iPhone 14'] } },
        ]
      : []),
  ],

  webServer: {
    // The production build, not `next dev`: dev-mode double-rendering and hot
    // reload make drag timing flaky for reasons that have nothing to do with
    // the code under test.
    command: 'npm run build:demo && npm run start -w @kraftwizard/forms-demo -- --port 3100',
    url: 'http://localhost:3100/builder',
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
