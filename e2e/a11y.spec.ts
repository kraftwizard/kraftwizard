import { test, expect } from '@playwright/test';

/**
 * Every route of the site, checked with axe in a real browser (DOC-09):
 * serious contrast failures on four routes, no skip link and no <main> on
 * most went unnoticed because nothing checked the site itself.
 */

const AXE = require.resolve('axe-core/axe.min.js');
const ROUTES = ['/', '/builder', '/docs', '/examples', '/pricing', '/changelog'];

type Violation = { id: string; impact: string | null; nodes: Array<{ target: string[] }> };

/**
 * Known on a phone's width (QA-01), reported for the site: none now. The
 * tables and the install line that scroll sideways there take focus
 * (site-kit's ScrollArea). A rule here that stops failing fails the test, so
 * its line is deleted with the fix.
 */
const PHONE_KNOWN: Record<string, string[]> = {};

/**
 * The site fades sections in as they scroll into view (`.site-reveal`, 560 ms).
 * Scanned mid-fade, their text is part-transparent: on WebKit in CI the home
 * page's code card read as 29 contrast failures, gone on the retry. With
 * reduced motion they are drawn as they end up, which is what axe should judge,
 * as a11y-states.spec.ts does.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const route of ROUTES) {
  test(`${route} has no serious or critical accessibility violations`, async ({ page }, info) => {
    await page.goto(route);
    await page.waitForLoadState('networkidle');
    await page.addScriptTag({ path: AXE });
    const violations = await page.evaluate(
      async () => ((await (window as unknown as { axe: { run: (c: Document) => Promise<{ violations: Violation[] }> } }).axe.run(document)).violations)
    );
    const known = info.project.name.startsWith('mobile-') ? (PHONE_KNOWN[route] ?? []) : [];
    const failing = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    const serious = failing
      .filter((v) => !known.includes(v.id))
      .map((v) => `${v.id} ×${v.nodes.length}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')}`);
    expect(serious).toEqual([]);
    expect(known.filter((id) => !failing.some((v) => v.id === id))).toEqual([]);
  });
}

test('the first Tab reaches a skip link to the content', async ({ page, browserName }) => {
  await page.goto('/pricing');
  // Safari's Tab skips links unless the user turns that on; Option+Tab reaches them.
  await page.keyboard.press(browserName === 'webkit' ? 'Alt+Tab' : 'Tab');
  const skip = page.getByRole('link', { name: 'Skip to content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#content')).toBeFocused();
});
