import { test, expect, type Page, type Locator } from '@playwright/test';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * QA audit of every input field at runtime, in the designer's preview: each is
 * filled in through its own interface, the form submitted, and the values
 * the submit hands over compared with what was entered. Then every field
 * required, submitted empty: each must say so. Light and dark get axe.
 */

const OUT = process.env.AUDIT_OUT ?? join(__dirname, 'out');
mkdirSync(OUT, { recursive: true });
const AXE = require.resolve('axe-core/axe.min.js');
const ABC = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
];

type Case = { type: string; label: string; props?: Record<string, unknown>; extra?: Record<string, unknown>; fill: (f: Locator, page: Page) => Promise<void>; expect: (v: unknown) => boolean; want: string };

/** Closes an open list or picker without closing the preview, which Escape does. */
async function closePopups(page: Page) {
  await page.locator('.kwf-builder-preview h2').first().click({ force: true });
  await page.waitForTimeout(150);
}

/** A day of the month the pickers open on, the current one. */
const day = (n: number) => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}`; };
async function pickDay(page: Page, n: number) {
  const grid = page.getByRole('grid').last();
  await grid.getByRole('gridcell', { name: new RegExp(`\\b${n}\\b`) }).first().click().catch(async () => {
    await grid.getByRole('button', { name: new RegExp(`\\b${n}\\b`) }).first().click();
  });
}

const CASES: Case[] = [
  { type: 'text', label: 'Text QA', fill: (f) => f.getByLabel('Text QA').fill('hello'), expect: (v) => v === 'hello', want: '"hello"' },
  { type: 'textarea', label: 'Textarea QA', fill: (f) => f.getByLabel('Textarea QA').fill('line one'), expect: (v) => v === 'line one', want: '"line one"' },
  { type: 'number', label: 'Number QA', fill: (f) => f.getByLabel('Number QA').fill('42'), expect: (v) => v === 42, want: '42 (a number)' },
  { type: 'email', label: 'Email QA', fill: (f) => f.getByLabel('Email QA').fill('qa@example.com'), expect: (v) => v === 'qa@example.com', want: '"qa@example.com"' },
  { type: 'password', label: 'Password QA', fill: (f) => f.getByLabel('Password QA').fill('s3cret!'), expect: (v) => v === 's3cret!', want: '"s3cret!"' },
  { type: 'search', label: 'Search QA', fill: (f) => f.getByLabel('Search QA').fill('query'), expect: (v) => v === 'query', want: '"query"' },
  { type: 'phone', label: 'Phone QA', fill: (f) => f.getByRole('textbox', { name: 'Phone QA' }).fill('5550123456'), expect: (v) => typeof v === 'string' && v.replace(/\D/g, '').endsWith('5550123456'), want: 'digits 5550123456' },
  { type: 'url', label: 'URL QA', fill: (f) => f.getByLabel('URL QA').fill('https://example.com'), expect: (v) => v === 'https://example.com', want: '"https://example.com"' },
  { type: 'numberFormat', label: 'Money QA', props: { format: 'currency', currency: 'USD' }, fill: async (f) => { const i = f.getByLabel('Money QA'); await i.click(); await i.pressSequentially('1234.5'); }, expect: (v) => v === 1234.5, want: '1234.5 (a number)' },
  { type: 'patternFormat', label: 'Pattern QA', props: { format: '###-###' }, fill: async (f) => { const i = f.getByLabel('Pattern QA'); await i.click(); await i.pressSequentially('123456'); }, expect: (v) => v === '123-456' || v === '123456', want: '"123-456" or "123456"' },
  { type: 'select', label: 'Select QA', props: { options: ABC }, fill: async (f, page) => { await f.getByRole('combobox', { name: 'Select QA' }).click(); await page.getByRole('option', { name: 'Beta' }).click(); }, expect: (v) => v === 'b', want: '"b"' },
  { type: 'checkbox', label: 'Checkbox QA', fill: (f) => f.getByRole('checkbox', { name: 'Checkbox QA' }).click(), expect: (v) => v === true, want: 'true' },
  { type: 'checkboxGroup', label: 'Group QA', props: { options: ABC }, fill: async (f) => { const g = f.getByRole('group', { name: 'Group QA' }); await g.getByRole('checkbox', { name: 'Alpha' }).click(); await g.getByRole('checkbox', { name: 'Gamma' }).click(); }, expect: (v) => JSON.stringify(v) === '["a","c"]', want: '["a","c"]' },
  { type: 'radio', label: 'Radio QA', props: { options: ABC }, fill: (f) => f.getByRole('radiogroup', { name: 'Radio QA' }).getByRole('radio', { name: 'Beta' }).click(), expect: (v) => v === 'b', want: '"b"' },
  { type: 'switch', label: 'Switch QA', fill: (f) => f.getByRole('switch', { name: 'Switch QA' }).click(), expect: (v) => v === true, want: 'true' },
  { type: 'autocomplete', label: 'Auto QA', props: { options: ABC }, fill: async (f, page) => { await f.getByRole('combobox', { name: 'Auto QA' }).fill('Gam'); await page.getByRole('option', { name: 'Gamma' }).click(); }, expect: (v) => v === 'c', want: '"c"' },
  { type: 'tags', label: 'Tags QA', fill: async (f) => { const i = f.getByRole('combobox', { name: 'Tags QA' }).or(f.getByLabel('Tags QA')).first(); await i.fill('red'); await i.press('Enter'); await i.fill('blue'); await i.press('Enter'); }, expect: (v) => JSON.stringify(v) === '["red","blue"]', want: '["red","blue"]' },
  { type: 'multiselect', label: 'Multi QA', props: { options: ABC }, fill: async (f, page) => { await f.getByRole('combobox', { name: 'Multi QA' }).click(); await page.getByRole('option', { name: 'Alpha' }).click(); await page.getByRole('option', { name: 'Beta' }).click(); await closePopups(page); }, expect: (v) => Array.isArray(v) && [...v].sort().join() === 'a,b', want: '["a","b"]' },
  { type: 'date', label: 'Date QA', fill: async (f, page) => { await f.getByRole('button', { name: /Date QA/ }).or(f.getByLabel('Date QA')).first().click(); await pickDay(page, 15); }, expect: (v) => v === day(15), want: `"${day(15)}"` },
  { type: 'time', label: 'Time QA', fill: async (f, page) => { await f.getByRole('button', { name: /Time QA/ }).or(f.getByLabel('Time QA')).first().click(); const s = page.locator('select.kwf-input'); await s.nth(0).selectOption({ label: '9' }).catch(() => s.nth(0).selectOption('9')); await s.nth(1).selectOption({ label: '30' }).catch(() => s.nth(1).selectOption('30')); await closePopups(page); }, expect: (v) => typeof v === 'string' && /^0?9:30/.test(v), want: '"09:30"' },
  { type: 'dateRange', label: 'Range QA', fill: async (f, page) => { await f.getByRole('combobox', { name: 'Range QA' }).or(f.getByRole('button', { name: /Range QA/ })).first().click(); await pickDay(page, 10); await pickDay(page, 12); await closePopups(page); }, expect: (v) => JSON.stringify(v) === JSON.stringify({ start: day(10), end: day(12) }), want: `{start:${day(10)}, end:${day(12)}}` },
  { type: 'slider', label: 'Slider QA', props: { min: 0, max: 10, step: 1 }, fill: async (f) => { const s = f.getByRole('slider').first(); await s.focus(); await s.press('ArrowRight'); await s.press('ArrowRight'); await s.press('ArrowRight'); }, expect: (v) => typeof v === 'number' && v > 0, want: 'a number above its start' },
  { type: 'rating', label: 'Rating QA', fill: (f) => f.getByRole('radiogroup', { name: 'Rating QA' }).getByRole('radio').nth(3).click(), expect: (v) => v === 4, want: '4' },
  { type: 'color', label: 'Colour QA', fill: async (f) => { const i = f.getByRole('textbox', { name: /Colour QA/ }).first(); await i.fill('#336699'); await i.press('Tab'); }, expect: (v) => typeof v === 'string' && v.toLowerCase() === '#336699', want: '"#336699"' },
  { type: 'file', label: 'File QA', fill: (f) => f.locator('input[type=file]').first().setInputFiles({ name: 'qa.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }), expect: (v) => JSON.stringify(v ?? '').includes('qa.txt'), want: 'a file named qa.txt' },
  { type: 'signature', label: 'Signature QA', fill: async (f, page) => { const c = f.locator('canvas').first(); await c.scrollIntoViewIfNeeded(); const b = (await c.boundingBox())!; await page.mouse.move(b.x + 20, b.y + 20); await page.mouse.down(); await page.mouse.move(b.x + 120, b.y + 60, { steps: 8 }); await page.mouse.up(); }, expect: (v) => typeof v === 'string' && v.length > 50, want: 'a drawn signature' },
  { type: 'richtext', label: 'Rich QA', fill: async (f) => { const e = f.locator('[contenteditable=true]').first(); await e.click(); await e.pressSequentially('Bold words'); }, expect: (v) => typeof v === 'string' && v.includes('Bold words'), want: 'html containing "Bold words"' },
  { type: 'matrix', label: 'Matrix QA', props: { rows: ['Speed', 'Price'], columns: ['Bad', 'Good'], inputType: 'radio' }, fill: async (f) => { const m = f.getByRole('group', { name: 'Matrix QA' }).or(f.getByRole('table')).first(); await m.getByRole('radio').nth(1).click(); await m.getByRole('radio').nth(2).click(); }, expect: (v) => JSON.stringify(v) === JSON.stringify({ Speed: 'Good', Price: 'Bad' }), want: '{Speed:"Good", Price:"Bad"}' },
  { type: 'table', label: 'Table QA', props: { columns: [{ id: 'item', header: 'Item', type: 'text' }, { id: 'qty', header: 'Qty', type: 'number' }], allowAdd: true, minRows: 1 }, fill: async (f) => { await f.getByRole('textbox', { name: /Item, Row 1/ }).fill('Bolt'); await f.getByRole('spinbutton', { name: /Qty, Row 1/ }).fill('3'); }, expect: (v) => Array.isArray(v) && (v[0] as Record<string, unknown>)?.item === 'Bolt' && (v[0] as Record<string, unknown>)?.qty === 3, want: '[{item:"Bolt", qty:3}]' },
];

function schemaOf(cases: Case[], required: boolean) {
  return {
    id: 'runtime-audit',
    version: '1.0.0',
    title: 'Runtime audit',
    fields: cases.map((c, i) => ({
      id: `f${i}`,
      name: `f_${c.type}`,
      type: c.type,
      props: { label: c.label, ...(required ? { required: true } : {}), ...(c.props ?? {}) },
      ...(required ? { validation: [{ type: 'required', message: `${c.label} is required` }] } : {}),
    })),
  };
}

async function openPreview(page: Page, schema: unknown) {
  await page.addInitScript(() => window.localStorage.removeItem('kraftwizard.forms.builder.draft'));
  await page.goto('/builder');
  await expect(page.getByRole('button', { name: 'Preview', exact: true })).toBeVisible({ timeout: 30_000 });
  const direct = page.getByRole('button', { name: 'Import JSON' });
  if (await direct.isVisible()) await direct.click();
  else {
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Import JSON' }).click();
  }
  const dialog = page.getByRole('dialog');
  await dialog.locator('textarea').fill(JSON.stringify(schema));
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await page.getByRole('button', { name: 'Preview', exact: true }).click();
  const form = page.locator('.kwf-builder-preview form').first();
  await expect(form).toBeVisible();
  return form;
}

test('every input field records what was entered', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  const form = await openPreview(page, schemaOf(CASES, false));
  const filled: Record<string, string> = {};
  for (const c of CASES) {
    try {
      await c.fill(form, page);
      filled[c.type] = 'ok';
      appendFileSync(join(OUT, 'runtime-progress.log'), `${c.type} ok\n`);
    } catch (e) {
      filled[c.type] = `could not fill: ${String(e).split('\n')[0].slice(0, 200)}`;
      await closePopups(page).catch(() => undefined);
    }
  }
  await page.locator('.kwf-builder-preview').getByRole('button', { name: /Submit/ }).last().click();
  await page.waitForTimeout(800);
  const pre = page.locator('.kwf-builder-preview pre').last();
  const text = (await pre.count()) ? await pre.innerText() : '';
  let values: Record<string, unknown> = {};
  try { values = JSON.parse(text); } catch { /* not submitted */ }
  const errorsShown = await page.locator('.kwf-builder-preview [role=alert], .kwf-builder-preview .kwf-error').allInnerTexts();
  const rows = CASES.map((c) => ({ type: c.type, fill: filled[c.type], got: values[`f_${c.type}`], want: c.want, pass: filled[c.type] === 'ok' && c.expect(values[`f_${c.type}`]) }));
  writeFileSync(join(OUT, 'runtime-values.json'), JSON.stringify({ submitted: !!text, errorsShown, rows, errors }, null, 2));
});

test('every required field says so when left empty', async ({ page }) => {
  const form = await openPreview(page, schemaOf(CASES, true));
  await page.locator('.kwf-builder-preview').getByRole('button', { name: /Submit/ }).last().click();
  await page.waitForTimeout(800);
  const shown = await page.locator('.kwf-builder-preview').innerText();
  const rows = CASES.map((c) => ({ type: c.type, message: shown.includes(`${c.label} is required`) }));
  const invalid = await form.locator('[aria-invalid=true]').count();
  const submitted = await page.locator('.kwf-builder-preview pre').count();
  writeFileSync(join(OUT, 'runtime-required.json'), JSON.stringify({ submitted: submitted > 0, ariaInvalid: invalid, rows }, null, 2));
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe on every input field, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await openPreview(page, schemaOf(CASES, true));
    await page.locator('.kwf-builder-preview').getByRole('button', { name: /Submit/ }).last().click();
    await page.waitForTimeout(600);
    await page.addScriptTag({ path: AXE });
    const v = await page.evaluate(async () => {
      const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string; impact: string; nodes: Array<{ target: string[] }> }> }> } };
      const r = await w.axe.run({ include: ['.kwf-builder-preview'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
      return r.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.slice(0, 3).map((n) => n.target.join(' ')) }));
    });
    appendFileSync(join(OUT, 'runtime-axe.jsonl'), JSON.stringify({ scheme, violations: v }) + '\n');
  });
}
