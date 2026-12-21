import { test, expect, type Page } from '@playwright/test';
import { canvas, openEditor, select, settled, step, toolbar } from './editor';

/**
 * The canvas in a real browser, where jsdom has no layout: zooming from the
 * keys (CNV-02), the minimap kept from assistive technology (CNV-04), moving
 * a step with one click (EMB-26), dialogs keeping Tab (EMB-28) and pans and
 * zooms that don't animate under reduced motion (EMB-28).
 */

const zoom = (page: Page) => toolbar(page).getByRole('button', { name: 'Reset zoom to 100%' });
const viewport = (page: Page) => page.evaluate(() => document.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform);

/** Focus on the empty canvas, where the editor's single keys work. */
async function onCanvas(page: Page) {
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } });
  await expect(page.locator('.kwwb-canvas')).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await settled(canvas(page));
});

test('zooms in, out and back to 100% from the keys, as the toolbar buttons do (CNV-02)', async ({ page }) => {
  // Zooms at once (EMB-28): an animated zoom shows a rounded 100% while it's still on its way, and the next key zooms from there.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await onCanvas(page);
  await page.keyboard.press('0');
  await expect(zoom(page)).toHaveText('100%');
  await page.keyboard.press('+');
  await expect(zoom(page)).toHaveText('120%');
  await page.keyboard.press('-');
  await expect(zoom(page)).toHaveText('100%');
  await page.keyboard.press('-');
  await expect(zoom(page)).toHaveText('83%');
  await page.keyboard.press('0');
  await expect(zoom(page)).toHaveText('100%');
  // The buttons say which key does the same.
  await expect(toolbar(page).getByRole('button', { name: 'Zoom in' })).toHaveAttribute('aria-keyshortcuts', '+');
  // Typing in a field is left alone.
  await select(page, 'Remember the greeting');
  const name = page.getByRole('textbox', { name: 'Step name' });
  await name.focus();
  await page.keyboard.press('+');
  await expect(zoom(page)).toHaveText('100%');
});

test('keeps the minimap out of the accessibility tree; the outline is the list to use (CNV-04)', async ({ page }) => {
  const map = page.locator('.react-flow__minimap');
  await expect(map).toBeVisible();
  await expect(page.locator('[aria-hidden="true"] .react-flow__minimap')).toHaveCount(1);
  const tree = await page.locator('.kwwb-canvas').ariaSnapshot();
  expect(tree).not.toMatch(/mini ?map/i);
});

test('moves a step with Move and one click, without dragging (EMB-26)', async ({ page }) => {
  const tag = step(page, 'Remember the greeting');
  const before = (await tag.boundingBox())!;
  // Its tools show while it's selected.
  await select(page, 'Remember the greeting');
  await tag.getByRole('button', { name: 'Move Remember the greeting' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Click where “Remember the greeting” should go' })).toBeVisible();
  const area = (await canvas(page).boundingBox())!;
  await page.mouse.click(area.x + 120, area.y + area.height - 120);
  await expect(page.getByRole('status').filter({ hasText: 'Click where' })).toHaveCount(0);
  await expect.poll(async () => (await tag.boundingBox())!.x).not.toBe(before.x);
});

test('a step taking focus never scrolls the canvas out from under the next click (EMB-26)', async ({ page }) => {
  // Chromium scrolled React Flow's root to bring a focused step into view, and React Flow scrolled it back a
  // frame later; Move's placing click in between landed on the root, not the canvas, and was ignored.
  const shift = await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.kwwb-canvas .react-flow')!;
    document.querySelector<HTMLElement>('.react-flow__node[data-id="greet"]')!.focus();
    root.scrollTo(200, 200);
    const pane = document.querySelector('.react-flow__pane')!.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    return [Math.round(pane.x - box.x), Math.round(pane.y - box.y), root.scrollLeft, root.scrollTop];
  });
  expect(shift).toEqual([0, 0, 0, 0]);
});

test('keeps Tab inside a dialog until it closes (EMB-28)', async ({ page }) => {
  await page.getByRole('button', { name: 'Test input' }).click();
  const dialog = page.getByRole('dialog', { name: 'Test input' });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  expect(await dialog.evaluate((d) => d.contains(document.activeElement))).toBe(true);
});

test.describe('with reduced motion (EMB-28)', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('zooms and fits at once instead of animating', async ({ page }) => {
    await onCanvas(page);
    const start = await viewport(page);
    // Read the viewport in the same task as the key: an animation would not have moved it yet.
    const after = await page.evaluate(() => {
      document.querySelector('.kwwb-canvas')!.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
      return document.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform;
    });
    expect(after).not.toBe(start);
  });
});

test('animates zooms without reduced motion, which the test above relies on telling apart', async ({ page }) => {
  await onCanvas(page);
  const start = await viewport(page);
  const after = await page.evaluate(() => {
    document.querySelector('.kwwb-canvas')!.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
    return document.querySelector<HTMLElement>('.react-flow__viewport')!.style.transform;
  });
  expect(after).toBe(start);
  await expect.poll(() => viewport(page)).not.toBe(start);
});
