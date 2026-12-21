import { test, expect, type Page } from '@playwright/test';
import { canvas, connection, field, inspector, openEditor, select, step } from './editor';

/**
 * The command palette in a real browser (G-38): opened from the keyboard,
 * searched and driven with the arrow keys, jumping to a step and adding one;
 * and axe on it, colour contrast included.
 */

const AXE = require.resolve('axe-core/axe.min.js');

const palette = (page: Page) => page.getByRole('dialog', { name: 'Search and commands' });
const search = (page: Page) => palette(page).getByRole('combobox', { name: 'Search steps and commands' });

/** Opens the palette with Ctrl/⌘ K from a step on the canvas. */
async function open(page: Page, key = 'ControlOrMeta+k') {
  await step(page, 'Start').locator('.kwwb-node-text').click();
  await page.keyboard.press(key);
  await expect(search(page)).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('Ctrl/⌘ K finds a step by name, and Enter jumps to it', async ({ page }) => {
  await open(page);
  await page.keyboard.type('greeting');
  const option = palette(page).getByRole('option', { name: /^Remember the greeting/ });
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await expect(search(page)).toHaveAttribute('aria-activedescendant', (await option.getAttribute('id'))!);
  await page.keyboard.press('Enter');

  await expect(palette(page)).toHaveCount(0);
  await expect(step(page, 'Remember the greeting')).toBeFocused();
  await expect(inspector(page).getByRole('textbox', { name: 'Step name' })).toHaveValue('Remember the greeting');
});

test('/ opens it too; the arrow keys choose and Enter adds a step after the selected one', async ({ page }) => {
  await select(page, 'Remember the greeting');
  await step(page, 'Remember the greeting').locator('.kwwb-node-text').click();
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await page.keyboard.type('add set');
  const options = palette(page).getByRole('option');
  await expect(options.first()).toContainText('Add “Set variable”');
  // Down and back up again, as a person checking what else there is would.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(options.first()).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');

  await expect(step(page, 'Set variable')).toBeVisible();
  await expect(connection(page, 'Remember the greeting', 'Set variable')).toHaveCount(1);
  await expect(field(page, 'Step name')).toHaveValue('Set variable');
});

test('runs a command, and Escape clears the search, then closes and gives focus back', async ({ page }) => {
  await open(page);
  await page.keyboard.type('keyboard shortcuts');
  await page.keyboard.press('Escape');
  await expect(search(page)).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);
  await expect(step(page, 'Start')).toBeFocused();

  await open(page);
  await page.keyboard.type('keyboard shortcuts');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toContainText('Search and commands');
});

test('the rail’s search button opens it with the mouse', async ({ page }) => {
  await page.getByRole('button', { name: 'Search and commands' }).click();
  await expect(search(page)).toBeFocused();
  // A click outside closes it.
  await canvas(page).click({ position: { x: 20, y: 20 } });
  await expect(palette(page)).toHaveCount(0);
});

test.describe('axe', () => {
  // No transitions, so axe reads every colour at rest rather than part-way through the palette's fade in.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });
  for (const theme of ['light', 'dark'] as const) {
    test(`${theme}: axe finds nothing wrong with the palette`, async ({ page }) => {
      await openEditor(page, theme);
      await open(page);
      await page.keyboard.type('e');
      await page.addScriptTag({ path: AXE });
      const found = await page.evaluate(async () => {
        const axe = (window as unknown as { axe: { run: (c: unknown) => Promise<{ violations: Array<{ id: string; nodes: Array<{ target: string[] }> }> }> } }).axe;
        const r = await axe.run({ include: [['.kwwb-palette']] });
        return r.violations.flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(' ')}`));
      });
      expect(found).toEqual([]);
    });
  }
});
