import { expect, test, type Page } from '@playwright/test';

/**
 * Every route of the site, checked with axe in a real browser, in both
 * themes, with every default rule on — colour contrast included. Serious and
 * critical violations fail.
 *
 * The workflow editor, run list and run inspector (`.kw-root`) are left out
 * of these runs: they are the package's own, and its own spec checks them in
 * both themes with the same rules (e2e/workflow/a11y.spec.ts), listing the
 * contrast its tokens fail today. Everything around them — the site, Orbit's
 * frame, the forms the MIT renderer draws — is checked here.
 */

const AXE = require.resolve('axe-core/axe.min.js');
const ROUTES = ['/', '/builder', '/docs', '/examples', '/pricing', '/changelog'];
const THEMES = ['light', 'dark'] as const;

type Violation = { id: string; impact: string | null; nodes: Array<{ target: string[] }> };

async function seriousViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  const violations = await page.evaluate(async () => {
    const axe = (window as unknown as { axe: { run: (context: unknown) => Promise<{ violations: Violation[] }> } }).axe;
    return (await axe.run({ include: [['body']], exclude: [['.kw-root']] })).violations;
  });
  return violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
}

for (const theme of THEMES) {
  for (const route of ROUTES) {
    test(`${route} in ${theme} has no serious or critical accessibility violations`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem('kw-theme', t), theme);
      await page.emulateMedia({ colorScheme: theme });
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await seriousViolations(page)).toEqual([]);
    });
  }
}

test('the home page’s test run, playground and run history pass too', async ({ page }) => {
  await page.goto('/');
  // The hero's test run, on the runtime in the page.
  await expect(page.getByText(/Run succeeded in/)).toBeVisible({ timeout: 20_000 });
  // The playground's Runs view starts a dry test run of its own and lists it.
  await page.getByRole('tab', { name: 'Runs' }).click();
  await expect(page.locator('#view-runs .kw-root').first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('tab', { name: 'Definition JSON' }).click();
  await expect(page.locator('#view-json')).toContainText('"schemaVersion": 1');
  expect(await seriousViolations(page)).toEqual([]);
});

test('the first Tab reaches a skip link to the content', async ({ page, browserName }) => {
  await page.goto('/pricing');
  // Safari's Tab skips links unless the user turns that on; Option+Tab reaches them.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#content')).toBeFocused();
});
