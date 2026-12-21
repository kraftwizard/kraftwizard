import { test, expect } from '@playwright/test';
import { field, openEditor, runPanel, select, setField, step, toolbar } from './editor';

/** A dry test run from the toolbar: it runs in the browser, and the run panel lists each step. */

test('a dry test run passes, and the run panel lists every step as succeeded', async ({ page }) => {
  await openEditor(page);
  const panel = runPanel(page);
  await expect(panel.locator('[data-role="run-status"]')).toHaveText('Idle');

  // Dry is the default when the host has no live test runs.
  await toolbar(page).getByRole('button', { name: 'Test run options' }).click();
  await expect(page.getByRole('menuitemradio', { name: /^Dry run/ })).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');

  await toolbar(page).getByRole('button', { name: 'Test run', exact: true }).click();

  await expect(panel.locator('[data-role="run-status"]')).toHaveText(/^PassedSimulated$/);
  await expect(panel).toContainText('2 steps');
  const log = panel.getByRole('log', { name: 'Run log' });
  await expect(log.getByRole('button', { name: 'Start: Succeeded' })).toBeVisible();
  await expect(log.getByRole('button', { name: 'Remember the greeting: Succeeded' })).toBeVisible();
  await expect(log.locator('.kwwb-line')).toHaveCount(2);
  await expect(log.locator('.kwwb-line.is-success')).toHaveCount(2);

  // The steps on the canvas show it too, and the toolbar offers another run.
  await expect(step(page, 'Remember the greeting').locator('.kwwb-node')).toHaveClass(/\bis-success\b/);
  await expect(toolbar(page).getByRole('button', { name: 'Run again', exact: true })).toBeVisible();
});

test('the test run uses the steps as edited, and shows their output in the inspector', async ({ page }) => {
  await openEditor(page);
  await select(page, 'Remember the greeting');
  await setField(field(page, 'Value *', 'combobox'), 'Hi there');

  await page.keyboard.press('ControlOrMeta+Enter');
  const log = runPanel(page).getByRole('log', { name: 'Run log' });
  await expect(log.getByRole('button', { name: 'Remember the greeting: Succeeded' })).toBeVisible();

  await page.getByRole('tab', { name: 'Input / Output' }).click();
  await expect(page.getByRole('complementary', { name: 'Step settings' })).toContainText('Hi there');
});
