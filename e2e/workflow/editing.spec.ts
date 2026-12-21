import { test, expect } from '@playwright/test';
import { canvas, centre, connection, connections, field, library, mouseDrag, openEditor, saveStatus, select, setField, settled, step, toolbar } from './editor';

/**
 * Editing on the canvas with the real mouse and keyboard: what jsdom can't
 * check, because React Flow's handles, hit-testing and drag thresholds need
 * real layout and real pointer events.
 */

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('a step dragged from the library is connected with a mouse drag between ports', async ({ page }) => {
  await page.getByRole('tab', { name: 'Steps' }).click();
  const item = library(page).getByRole('button', { name: /^Set variable / });
  await settled(canvas(page));

  // Dropped beside the last step, to its left, not under it: the editor connects a step dropped under one by itself.
  const greet = step(page, 'Remember the greeting');
  const node = (await greet.boundingBox())!;
  const area = (await canvas(page).boundingBox())!;
  const drop = { x: Math.max(node.x - 160, area.x + 130) - area.x, y: node.y + node.height + 100 - area.y };
  await item.dragTo(canvas(page), { targetPosition: drop });

  const added = step(page, 'Set variable');
  await expect(added).toBeVisible();
  await expect(saveStatus(page)).toHaveText('Unsaved changes');
  await expect(connections(page)).toHaveCount(1);

  // From the greeting step's output port to the new step's input port.
  const out = greet.locator('.react-flow__handle.source.kwwb-port-out');
  const into = added.locator('.react-flow__handle.target');
  await mouseDrag(page, await centre(out), await centre(into));

  await expect(connection(page, 'Remember the greeting', 'Set variable')).toHaveCount(1);
  await expect(connections(page)).toHaveCount(2);
});

test('a step clicked in the library goes under the last step, connected to it', async ({ page }) => {
  await page.getByRole('tab', { name: 'Steps' }).click();
  await library(page).getByRole('button', { name: /^Set variable / }).click();
  await expect(step(page, 'Set variable')).toBeVisible();
  await expect(connection(page, 'Remember the greeting', 'Set variable')).toHaveCount(1);
  // The new step is selected, with its settings open.
  await expect(field(page, 'Step name')).toHaveValue('Set variable');
});

test('a setting edited in the inspector shows on the step, and undo and redo take it back and forth', async ({ page }) => {
  await select(page, 'Remember the greeting');
  const value = field(page, 'Value *', 'combobox');
  await setField(value, 'Hi there');

  const greet = step(page, 'Remember the greeting');
  await expect(greet).toContainText('vars.greeting = Hi there');
  await expect(saveStatus(page)).toHaveText('Unsaved changes');

  await toolbar(page).getByRole('button', { name: 'Undo' }).click();
  await expect(greet).toContainText('vars.greeting = Hello');
  await expect(value).toHaveValue('Hello');

  await toolbar(page).getByRole('button', { name: 'Redo' }).click();
  await expect(greet).toContainText('vars.greeting = Hi there');
  await expect(value).toHaveValue('Hi there');
  await expect(toolbar(page).getByRole('button', { name: 'Redo' })).toBeDisabled();
});

test('Delete removes the selected step and its connection; the undo shortcut brings them back', async ({ page }) => {
  await select(page, 'Remember the greeting');
  await expect(step(page, 'Remember the greeting')).toBeFocused();
  await page.keyboard.press('Delete');

  await expect(step(page, 'Remember the greeting')).toHaveCount(0);
  await expect(connections(page)).toHaveCount(0);
  await expect(step(page, 'Start')).toBeVisible();

  // Focus is lost with the deleted step (see the next test), so it goes back to a step first.
  await step(page, 'Start').locator('.kwwb-node-text').click();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(step(page, 'Remember the greeting')).toBeVisible();
  await expect(connection(page, 'Start', 'Remember the greeting')).toHaveCount(1);
});

test('after Delete, focus stays in the editor, so the next shortcut still works', async ({ page }) => {
  await select(page, 'Remember the greeting');
  await page.keyboard.press('Delete');
  await expect(step(page, 'Remember the greeting')).toHaveCount(0);
  // Focus comes back on the next frame, which on a loaded machine is after the step has gone.
  await expect(page.locator('.kwwb-canvas')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(step(page, 'Remember the greeting')).toBeVisible({ timeout: 2000 });
});
