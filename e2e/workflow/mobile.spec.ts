import { test, expect } from '@playwright/test';
import { canvas, library, openEditor, runPanel, step, toolbar } from './editor';

/**
 * The editor on a phone (QA-01): run only by the mobile projects, which the
 * other specs skip — they're written for the desktop layout, with the library
 * and the inspector beside the canvas. On a phone the inspector opens from the
 * toolbar's Properties button and the library from the bar under the canvas,
 * and everything is a tap.
 */

const AXE = require.resolve('axe-core/axe.min.js');

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('fits the phone: no sideways scroll, the toolbar and every step in view', async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(toolbar(page)).toBeInViewport();
  for (const name of ['Start', 'Remember the greeting']) await expect(step(page, name)).toBeInViewport();
});

test('a tapped step’s settings open from Properties, and an edit shows on the step', async ({ page }) => {
  await step(page, 'Remember the greeting').tap();
  await toolbar(page).getByRole('button', { name: 'Properties' }).tap();
  const settings = page.getByRole('complementary', { name: 'Step settings' });
  const name = settings.getByRole('textbox', { name: 'Step name', exact: true });
  await expect(name).toBeInViewport();
  await expect(name).toHaveValue('Remember the greeting');
  await name.fill('Say hello');
  await name.press('Tab');
  await expect(step(page, 'Say hello')).toBeAttached();
});

test('a step tapped in the library is added and connected under the last one', async ({ page }) => {
  await page.getByRole('tab', { name: 'Steps' }).tap();
  await library(page).getByRole('button', { name: /^Set variable / }).tap();
  await expect(canvas(page).getByRole('group', { name: /^Set variable, / })).toBeAttached();
  await expect(canvas(page).getByRole('group', { name: 'Connection from Remember the greeting to Set variable', exact: true })).toBeAttached();
});

test('a test run from the toolbar passes, and the run panel says so', async ({ page }) => {
  await toolbar(page).getByRole('button', { name: 'Test run', exact: true }).tap();
  await expect(runPanel(page).locator('[data-role="run-status"]')).toHaveText(/^PassedSimulated$/);
});

test('axe finds no serious or critical violations in the phone layout', async ({ page }) => {
  await page.addScriptTag({ path: AXE });
  const result = await page.evaluate(() => (window as unknown as { axe: { run: (c: Document) => Promise<{ violations: Array<{ id: string; impact: string | null; nodes: Array<{ target: string[] }> }> }> } }).axe.run(document));
  const serious = result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target.join(' ')}`));
  // The desktop's known contrast pair isn't here: the toolbar shows its status as an icon.
  expect(serious).toEqual([]);
});
