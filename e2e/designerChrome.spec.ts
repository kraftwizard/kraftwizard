import { test, expect } from '@playwright/test';

/**
 * What a host's page does to the designer's chrome, in a real browser: jsdom
 * has no layout and no cascade.
 */

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => window.localStorage.removeItem('kraftwizard.forms.builder.draft'));
});

test('the theme presets have a background under a host’s button reset', async ({ page }) => {
  await page.goto('/builder');
  // What Tailwind's preflight, among others, does to every button on a page.
  await page.addStyleTag({ content: 'button { background: transparent; }' });
  await page.getByRole('button', { name: 'Settings' }).click();
  const preset = page.getByRole('button', { name: 'Forest' });
  await expect(preset).toBeVisible();
  const background = await preset.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).not.toBe('rgba(0, 0, 0, 0)');
});

test.describe('at a width where the palette is a drawer', () => {
  test.use({ viewport: { width: 1100, height: 800 } });

  test('Settings shows its panel at once', async ({ page }) => {
    await page.goto('/builder');
    await expect(page.locator('.kwf-builder')).toHaveClass(/kwf-builder--compact/);
    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.locator('.kwf-builder-main')).toHaveClass(/kwf-drawer-left-open/);
    const preset = page.getByRole('button', { name: 'Forest' });
    await expect(preset).toBeVisible();
    await expect.poll(async () => (await preset.boundingBox())!.x).toBeGreaterThanOrEqual(0);
    await expect(preset).toBeInViewport();
  });
});

test('no button of the designer’s own wears the browser’s button, on a page with no reset', async ({ page }) => {
  // `border` set a width and no style, and a button with no background of its
  // own kept the browser's: a column's remove button, Add Column and the
  // preview's device buttons were grey and raised.
  await page.goto('/builder');
  await page.locator('.kwf-palette-item').filter({ hasText: /^Columns$/ }).first().click();
  await expect(page.getByRole('button', { name: /Remove column 1/ })).toBeVisible();

  /** The designer's visible buttons that look like a bare <button> on this page. */
  const browserLooking = () =>
    page.evaluate(() => {
      const bare = document.body.appendChild(document.createElement('button'));
      const plain = getComputedStyle(bare).backgroundColor;
      bare.remove();
      return [...document.querySelectorAll('button')]
        .filter((b) => (b as HTMLElement).offsetParent && !b.closest('.kwf-root'))
        .filter((b) => {
          const s = getComputedStyle(b);
          return (/^(outset|inset)$/.test(s.borderTopStyle) && parseFloat(s.borderTopWidth) > 0) || s.backgroundColor === plain;
        })
        .map((b) => b.getAttribute('aria-label') || b.textContent?.trim() || b.className);
    });

  expect(await browserLooking()).toEqual([]);
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await browserLooking()).toEqual([]);
});
