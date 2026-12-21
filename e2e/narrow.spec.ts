import { test, expect } from '@playwright/test';

/**
 * The designer at a tablet's width (768px): both side panels are drawers.
 * The palette arrived docked and then slid away, clipped meanwhile, so the
 * first thing people saw was "xt Area" and "mail" at the edge of the page.
 */

test.use({ viewport: { width: 768, height: 900 } });

test('at 768px the panels are closed drawers that open fully into view, with no sideways scroll', async ({ page }) => {
  await page.addInitScript(() => window.localStorage.removeItem('kraftwizard.forms.builder.draft'));
  await page.goto('/builder');
  const builder = page.locator('.kwf-builder');
  await expect(builder).toHaveClass(/kwf-builder--narrow/);

  const palette = page.locator('.kwf-builder-palette');
  const properties = page.locator('.kwf-builder-properties');
  // Closed, and wholly off-screen rather than partly on it.
  expect((await palette.boundingBox())!.x + (await palette.boundingBox())!.width).toBeLessThanOrEqual(0);
  expect((await properties.boundingBox())!.x).toBeGreaterThanOrEqual(768);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);

  await page.getByRole('button', { name: 'Components panel' }).click();
  await expect(page.locator('.kwf-builder-main')).toHaveClass(/kwf-drawer-left-open/);
  await expect
    .poll(async () => (await palette.boundingBox())!.x)
    .toBe(0);
  const item = page.locator('.kwf-palette-item').first();
  const box = (await item.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(768);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(768);
});
