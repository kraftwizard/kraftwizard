import { test, expect } from '@playwright/test';
import { canvas, centre, connection, connections, library, mouseDrag, openEditor, settled, step } from './editor';

/**
 * End finishes the run (FLW-05): nothing can follow it, not even on error.
 * Drawing an error connection out of it is refused, with a message, as other
 * refused connections are. jsdom can't drag React Flow's handles.
 */

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('refuses an error connection drawn out of End, and says why', async ({ page }) => {
  await page.getByRole('tab', { name: 'Steps' }).click();
  await library(page).getByRole('button', { name: /^End / }).click();
  const end = step(page, 'End');
  await expect(end).toBeVisible();
  await expect(connection(page, 'Remember the greeting', 'End')).toHaveCount(1);
  // A step with nowhere to join, since End has no output.
  await library(page).getByRole('button', { name: /^Set variable / }).click();
  const added = step(page, 'Set variable');
  await expect(added).toBeVisible();
  await settled(canvas(page));
  await expect(connections(page)).toHaveCount(2);

  await mouseDrag(page, await centre(end.locator('.react-flow__handle.source.kwwb-port-err')), await centre(added.locator('.react-flow__handle.target')));

  await expect(page.locator('.kw-toasts')).toContainText('Nothing can follow “End”: it finishes the run');
  await expect(connection(page, 'End', 'Set variable')).toHaveCount(0);
  await expect(connections(page)).toHaveCount(2);
});
