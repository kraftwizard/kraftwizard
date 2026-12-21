import { test, expect, type Page } from '@playwright/test';
import { field, inspector, library, openEditor, setField, step } from './editor';

/**
 * Data mapping by dragging, in a real browser (G-38): a value of an earlier
 * step dragged from the variable picker onto a setting inserts its `{{ }}`,
 * with real HTML drag and drop, which jsdom can't do; and the same from the
 * keyboard through Insert variable.
 */

const picker = (page: Page) => page.getByRole('dialog', { name: 'Insert variable' });

/** Adds a Set variable step after the greeting, selected, with its settings in the inspector, and opens the variable picker. */
async function newStepWithPicker(page: Page) {
  await page.getByRole('tab', { name: 'Steps' }).click();
  await library(page).getByRole('button', { name: /^Set variable / }).click();
  await expect(step(page, 'Set variable')).toBeVisible();
  await expect(field(page, 'Step name')).toHaveValue('Set variable');
  await inspector(page).getByRole('button', { name: 'Insert variable' }).click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole('textbox', { name: 'Search variables' })).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('a value of an earlier step dragged onto a setting inserts its {{ }}', async ({ page }) => {
  await newStepWithPicker(page);
  const value = field(page, 'Value *', 'combobox');
  await setField(value, 'Hi ');
  const chip = picker(page).getByRole('button', { name: '{{greet.value}}' });
  await expect(chip).toBeVisible();
  // The picker sits beside the inspector, so the field it maps into is in view.
  await expect(value).toBeInViewport();
  await chip.dragTo(value);

  await expect(value).toHaveValue('Hi {{greet.value}}');
  await expect(step(page, 'Set variable')).toBeVisible();
  // The picker stays open for the next one.
  await expect(picker(page)).toBeVisible();
});

test('the keyboard does the same through Insert variable', async ({ page, browserName }) => {
  await newStepWithPicker(page);
  await page.keyboard.press('Escape');
  await expect(picker(page)).toHaveCount(0);
  const value = field(page, 'Value *', 'combobox');
  await value.focus();
  // Back to the button, then into the picker, all from the keyboard.
  const open = inspector(page).getByRole('button', { name: 'Insert variable' });
  await open.focus();
  await page.keyboard.press('Enter');
  await expect(picker(page).getByRole('textbox', { name: 'Search variables' })).toBeFocused();
  await page.keyboard.type('greet.value');
  const chip = picker(page).getByRole('button', { name: '{{greet.value}}' });
  // Tab, where it reaches buttons: Safari's, and WebKit's here, skips them by default.
  if (browserName !== 'webkit') {
    await page.keyboard.press('Tab');
    await expect(chip).toBeFocused();
    await page.keyboard.press('Shift+Tab');
  }
  // The arrow keys, in every browser.
  await page.keyboard.press('ArrowDown');
  await expect(chip).toBeFocused();
  await page.keyboard.press('Enter');

  await expect(picker(page)).toHaveCount(0);
  await expect(value).toHaveValue('{{greet.value}}');
});
