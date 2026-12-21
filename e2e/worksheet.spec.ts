import { test, expect, type Page } from '@playwright/test';

/**
 * A technical worksheet in a real browser, light and dark, on a desktop and a
 * phone: a made-up sheet of readings, weighted and totalled, with two results
 * from the total. Each figure is worked by hand here, against the formula on
 * the sheet: on a phone its rows are cards, and nothing scrolls sideways.
 */

const AXE = require.resolve('axe-core/axe.min.js');
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const WEIGHTS = [1, 2, 2, 1];
const SCHEMA = {
  id: 'sheet',
  version: '1.0.0',
  document: { number: 'QA-WS-7', revision: '2', issued: '2026', header: 'Load test worksheet', footer: 'Reproduce in full only.' },
  fields: [
    { id: 'width', name: 'width', type: 'number', props: { label: 'Width', unit: 'mm', required: true } },
    {
      id: 'readings',
      name: 'readings',
      type: 'table',
      props: {
        label: 'Readings',
        columns: [
          { id: 'minutes', header: 'Minutes', kind: 'readOnly', type: 'number' },
          { id: 'load', header: 'Load', type: 'number', unit: 'kN', required: true },
          { id: 'weight', header: 'Weight', kind: 'readOnly', type: 'number' },
          { id: 'weighted', header: 'Weighted', kind: 'computed', expression: 'load * weight', decimals: 1, total: 'sum' },
        ],
        fixedRows: WEIGHTS.map((weight, index) => ({ minutes: index * 30, weight })),
      },
    },
    { id: 'charge', name: 'charge', type: 'number', props: { label: 'Charge', unit: 'C', decimals: 0, displayOnly: true }, computed: { expression: 'sumOf(readings, "weighted") * 900', blankWhen: ['readings.weighted'] } },
    { id: 'adjusted', name: 'adjusted', type: 'number', props: { label: 'Adjusted', unit: 'C', decimals: 2, displayOnly: true }, computed: { expression: 'charge * (95 / width) ** 2', blankWhen: ['charge', 'width'] } },
  ],
};

async function preview(page: Page) {
  await page.addInitScript(() => window.localStorage.clear());
  await page.goto('/builder');
  await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeVisible();
  const direct = page.getByRole('button', { name: 'Import JSON' });
  if (await direct.isVisible()) await direct.click();
  else {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Import JSON' }).click();
  }
  const dialog = page.getByRole('dialog');
  await dialog.locator('textarea').fill(JSON.stringify(SCHEMA));
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const form = page.locator('form.kwf-form');
  await expect(form.getByRole('spinbutton', { name: 'Load, 0' })).toBeVisible();
  return form;
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}: readings work out to the hand-worked figures, with no serious accessibility violation`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme });
    const form = await preview(page);
    await expect(form.locator('.kwf-document-facts')).toHaveText('Document no. QA-WS-7 · Revision 2 · Issued 2026');
    const output = (name: string) => form.getByRole('status', { name });

    // Blank readings work out to nothing, not 0.
    await expect(output('Total, Weighted')).toHaveText('');
    await expect(form.getByLabel('Charge')).toHaveText('');

    await form.getByLabel('Width').fill('100');
    await form.getByRole('spinbutton', { name: 'Load, 0' }).fill('1.5');
    await form.getByRole('spinbutton', { name: 'Load, 30' }).fill('2');
    await form.getByRole('spinbutton', { name: 'Load, 60' }).fill('2.5');
    await form.getByRole('spinbutton', { name: 'Load, 90' }).fill('3');

    // By hand: 1.5 × 1, 2 × 2, 2.5 × 2, 3 × 1 = 1.5, 4, 5, 3, total 13.5.
    await expect(output('Weighted, 30')).toHaveText('4.0');
    await expect(output('Weighted, 60')).toHaveText('5.0');
    await expect(output('Total, Weighted')).toHaveText('13.5');
    // 13.5 × 900 = 12,150; × (95 / 100)² = 12,150 × 0.9025 = 10,965.375.
    await expect(form.getByLabel('Charge')).toHaveText('12150 C');
    await expect(form.getByLabel('Adjusted')).toHaveText('10965.38 C');

    await page.addScriptTag({ path: AXE });
    const violations = await page.evaluate(async () => (await (window as unknown as { axe: { run: (c: Document) => Promise<{ violations: Array<{ id: string; impact: string | null }> }> } }).axe.run(document)).violations);
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id), info.project.name).toEqual([]);
  });
}

test('on a narrow form each row is a card, and nothing scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  const form = await preview(page);
  const cell = form.locator('.kwf-table-worksheet tbody tr').first().locator('td').first();
  await expect(cell).toHaveCSS('display', 'flex');
  // Firefox gives a pseudo-element's content unresolved, so the label is read from its attribute.
  await expect(cell).toHaveAttribute('data-label', 'Load');
  expect(await cell.evaluate((el) => getComputedStyle(el, '::before').content)).not.toBe('none');
  const overflow = await form.locator('.kwf-table-wrapper').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await form.getByRole('spinbutton', { name: 'Load, 0' }).fill('2');
  await expect(form.getByRole('status', { name: 'Weighted, 0' })).toHaveText('2.0');
});
