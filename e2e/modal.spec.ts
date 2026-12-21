import { test, expect, type Page } from '@playwright/test';

/**
 * The Modal's dialog is on screen and takes clicks (LAY-02).
 *
 * Radix renders the overlay and the dialog as siblings, and the stylesheet
 * centred only the overlay's children, so the dialog sat in normal flow at the
 * end of the form — below the fold in any form of a dozen fields — painted
 * under a fixed, full-viewport overlay. Users saw a grey screen, and a click
 * anywhere hit the overlay and closed the dialog. jsdom lays nothing out, so
 * only a real browser can check this.
 */

const PALETTE_ITEM = '.kwf-palette-item';

async function openBuilder(page: Page) {
  await page.addInitScript(() => window.localStorage.removeItem('kraftwizard.forms.builder.draft'));
  await page.goto('/builder');
  await expect(page.locator(PALETTE_ITEM).first()).toBeVisible();
}

const add = (page: Page, label: string) =>
  page
    .locator(PALETTE_ITEM)
    .filter({ hasText: new RegExp(`^${label}$`) })
    .first()
    .click();

test('a modal opened from a long form is centred and hit-testable', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openBuilder(page);
  // Enough fields to push the end of the form well below the fold.
  for (let i = 0; i < 10; i++) {
    await add(page, 'Text');
    await page.keyboard.press('Escape');
  }
  await add(page, 'Modal');

  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const form = page.locator('form.kwf-form');
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Open dialog' }).click();

  const dialog = page.getByRole('dialog', { name: 'Dialog' });
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  // Inside the viewport, not below it.
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(800);

  // The point at its centre belongs to the dialog, not to the overlay.
  const centre = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
  const hit = await page.evaluate(
    ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest('[role="dialog"]')),
    centre
  );
  expect(hit).toBe(true);

  // Clicking inside it keeps it open; clicking the overlay closes it.
  await page.mouse.click(centre.x, centre.y);
  await expect(dialog).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});
