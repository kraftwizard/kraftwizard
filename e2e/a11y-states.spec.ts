import { test, expect, type Page } from '@playwright/test';

/**
 * axe on form fields in the states a route scan never sees (QA-01): disabled,
 * showing errors after a failed submit, and with a select's list or a date
 * picker open. One schema with every state, imported into the designer and
 * shown in its preview, light and dark, with every default rule on, colour
 * contrast included. The designer behind the preview is the route scan's
 * (a11y.spec.ts), so the whole page is held to no serious or critical
 * violation.
 */

const AXE = require.resolve('axe-core/axe.min.js');
type Violation = { id: string; impact: string | null; nodes: Array<{ target: string[]; any: Array<{ data?: { fgColor?: string; bgColor?: string; contrastRatio?: number } | null }> }> };

/**
 * Today's violations, each by element and colours, routed to the forms
 * packages. The list is exact: a new violation fails, and so does one that's
 * gone (then delete its line).
 */
const KNOWN: Record<string, string[]> = {};

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const SCHEMA = {
  id: 'states',
  version: '1.0.0',
  fields: [
    { id: 'name', name: 'name', type: 'text', props: { label: 'Full name', required: true } },
    { id: 'plan', name: 'plan', type: 'select', props: { label: 'Plan', required: true, options: [{ label: 'Free', value: 'free' }, { label: 'Pro', value: 'pro' }] } },
    { id: 'start', name: 'start', type: 'date', props: { label: 'Start date', required: true } },
    { id: 'size', name: 'size', type: 'radio', props: { label: 'Team size', required: true, options: [{ label: '1–10', value: 's' }, { label: '11–50', value: 'm' }] } },
    { id: 'account', name: 'account', type: 'text', props: { label: 'Account ID', disabled: true, defaultValue: 'acc_123' } },
    { id: 'region', name: 'region', type: 'select', props: { label: 'Region', disabled: true, options: [{ label: 'EU', value: 'eu' }] } },
    { id: 'terms', name: 'terms', type: 'checkbox', props: { label: 'Accepted the terms', disabled: true } },
    { id: 'total', name: 'total', type: 'text', props: { label: 'Total', readOnly: true, defaultValue: '€240' } },
    { id: 'send', type: 'button', props: { label: 'Send', buttonType: 'submit' } },
  ],
};

/** The schema in the designer's preview; returns the preview's form. */
async function preview(page: Page) {
  await page.addInitScript(() => window.localStorage.clear());
  await page.goto('/builder');
  await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeVisible();
  // On a phone the toolbar keeps it in More actions.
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
  await expect(form.getByLabel('Account ID')).toBeDisabled();
  return form;
}

const STATES: Record<string, (page: Page) => Promise<void>> = {
  'disabled and read-only fields, at rest': async (page) => {
    await preview(page);
  },
  'errors after a failed submit': async (page) => {
    const form = await preview(page);
    await form.getByRole('button', { name: 'Send' }).click();
    await expect(form.locator('[aria-invalid="true"]').first()).toBeVisible();
  },
  'a select’s list open': async (page) => {
    const form = await preview(page);
    await form.getByRole('combobox', { name: /^Plan/ }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    // The list highlights an option as it opens, and WebKit recolours it over a
    // few frames: the option's background and colour first, then, a frame
    // later, the label inside it, which inherits that colour. Scanned in that
    // frame, axe read the label's old colour on the new background (CI, WebKit
    // and iPhone: #17151f on #5b4cf0, 3.21:1). Scan once the label has caught up.
    const highlighted = page.locator('[role="option"][data-highlighted]');
    await expect(highlighted).toHaveCount(1);
    await expect
      .poll(() =>
        highlighted.evaluate((option) => {
          const label = option.querySelector('span');
          const style = getComputedStyle(option);
          return !!label && style.backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(label).color === style.color;
        })
      )
      .toBe(true);
  },
  'a date picker open': async (page) => {
    // A date that showed the today cell on the browser's button face, below
    // AA, before the calendar's buttons set their own background.
    await page.clock.setFixedTime(new Date('2026-11-10T12:00:00'));
    const form = await preview(page);
    await form.getByRole('combobox', { name: /^Start date/ }).click();
    await expect(page.getByRole('grid').or(page.getByRole('dialog', { name: /date|calendar/i })).first()).toBeVisible();
  },
};

for (const scheme of ['light', 'dark'] as const) {
  for (const [state, reach] of Object.entries(STATES)) {
    test(`${scheme}, ${state}: no serious or critical accessibility violations`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await reach(page);
      await page.addScriptTag({ path: AXE });
      const violations = await page.evaluate(async () => (await (window as unknown as { axe: { run: (c: Document) => Promise<{ violations: Violation[] }> } }).axe.run(document)).violations);
      const serious = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .flatMap((v) =>
          v.nodes.map((n) => {
            const d = n.any.find((c) => c.data?.fgColor)?.data;
            return `${v.id} ${n.target.join(' ')}${d ? `: ${d.fgColor} on ${d.bgColor} (${d.contrastRatio}:1)` : ''}`;
          })
        )
        .sort();
      expect(serious).toEqual(KNOWN[`${scheme}, ${state}`] ?? []);
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test(`${scheme}, a date picker open on 2026-11-10: its days and arrows sit on the picker, not the browser's button face`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-10T12:00:00'));
    await page.emulateMedia({ colorScheme: scheme });
    const form = await preview(page);
    await form.getByRole('combobox', { name: /^Start date/ }).click();
    await expect(page.locator('.kwf-calendar-day.kwf-today')).toHaveText('10');
    await page.mouse.move(0, 0);
    const backgrounds = await page.evaluate(() => [...new Set([...document.querySelectorAll('.kwf-calendar-day:not(.kwf-selected), .kwf-calendar-nav')].map((b) => getComputedStyle(b).backgroundColor))]);
    expect(backgrounds).toEqual(['rgba(0, 0, 0, 0)']);
  });
}
