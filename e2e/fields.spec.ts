import { test, expect, type Page } from '@playwright/test';

/**
 * Fields configured in the designer behave that way in the published form.
 *
 * Each case builds a form through the palette and the properties panel, then
 * checks the preview — the path a customer takes, where the review found
 * settings that were saved and then ignored.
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

const selectOnCanvas = (page: Page, type: string) =>
  page.locator(`.kwf-canvas-field[data-field-type="${type}"]`).first().click();

async function openPreview(page: Page) {
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const form = page.locator('form.kwf-form');
  await expect(form).toBeVisible();
  return form;
}

test.describe('designed fields in the published form', () => {
  test('a button set to "Reset the form" resets it', async ({ page }) => {
    await openBuilder(page);
    await add(page, 'Text');
    await page.keyboard.press('Escape');
    await add(page, 'Button');
    await selectOnCanvas(page, 'button');
    // This setting used to write `actionType`, which the button never read.
    await page.getByLabel('Action', { exact: true }).selectOption({ label: 'Reset the form' });

    const form = await openPreview(page);
    const input = form.getByLabel('Text Field');
    await input.fill('typed');
    await form.getByRole('button', { name: 'Submit' }).click();
    await expect(input).toHaveValue('');
  });

  test('date limits set in the designer grey out days', async ({ page }) => {
    await openBuilder(page);
    await add(page, 'Date');
    await selectOnCanvas(page, 'date');
    await page.getByLabel('Default value').fill('2026-01-15');
    await page.getByLabel('Latest date').fill('2026-01-20');

    const form = await openPreview(page);
    await form.getByLabel('Date').click();
    await expect(page.getByRole('button', { name: /January 20, 2026/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /January 21, 2026/ })).toBeDisabled();
  });

  test('a failed submit opens the collapsed panel holding the error', async ({ page }) => {
    await openBuilder(page);
    await add(page, 'Panel');
    // The new panel is selected by the insert, so this goes after it; select
    // the panel explicitly to put the field inside.
    await selectOnCanvas(page, 'panel');
    await add(page, 'Text');
    await selectOnCanvas(page, 'text');
    await page.getByRole('tab', { name: 'Rules' }).click();
    await page.getByLabel('Add validation rule').selectOption('required');

    const form = await openPreview(page);
    const header = form.getByRole('button', { name: /Panel/ });
    await header.click();
    await expect(header).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('button', { name: 'Submit Form' }).click();
    await expect(header).toHaveAttribute('aria-expanded', 'true');
    await expect(form.getByLabel('Text Field')).toBeFocused();
  });
});
