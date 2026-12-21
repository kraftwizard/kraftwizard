import { test, type Page } from '@playwright/test';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * QA audit of every field type in the designer: for each palette item, every
 * control on every inspector tab is changed, and the saved form must change
 * with it; the canvas and the inspector must not fail; the preview must
 * render; no console error; axe on canvas and preview. One JSON line per
 * finding, in AUDIT_OUT.
 */

const OUT = process.env.AUDIT_OUT ?? join(__dirname, 'out');
mkdirSync(OUT, { recursive: true });
const AXE = require.resolve('axe-core/axe.min.js');
const DRAFT = 'kraftwizard.forms.builder.draft';
const TABS = ['Main', 'Style', 'Actions', 'Rules', 'Translate'];

type Node = { id: string; type: string; children?: Node[]; [k: string]: unknown };
const find = (nodes: Node[], id: string): Node | undefined => {
  for (const n of nodes) {
    if (n.id === id) return n;
    const inner = n.children && find(n.children, id);
    if (inner) return inner;
  }
  return undefined;
};

async function draft(page: Page) {
  return page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  }, DRAFT);
}

async function fieldJson(page: Page, id: string) {
  const d = await draft(page);
  const f = d ? find(d.fields ?? [], id) : undefined;
  return { field: f ? JSON.stringify(f) : '', form: d ? JSON.stringify({ ...d, fields: undefined }) : '' };
}

async function settle(page: Page) {
  await page.waitForTimeout(450);
}

const PALETTE = [
  'Text', 'Text Area', 'Number', 'Email', 'Password', 'Search', 'Phone', 'URL', 'Formatted Number', 'Pattern Input', 'Select', 'Checkbox',
  'Checkbox Group', 'Radio Group', 'Switch', 'Autocomplete', 'Tags', 'Multi Select', 'Date', 'Time', 'Date & Time', 'Date Range', 'Slider',
  'Range', 'Rating', 'Colour', 'File Upload', 'Button', 'Reset Button', 'Divider', 'Label', 'Heading', 'Spacer', 'Alert', 'Image',
  'Static Text', 'HTML', 'Link', 'Progress Bar', 'Progress Ring', 'Tooltip', 'Breadcrumb', 'Menu', 'Placeholder', 'Panel', 'Tabs', 'Tab',
  'Wizard', 'Wizard Step', 'Columns', 'Column', 'Cell', 'Header Cell', 'Card', 'Container', 'Modal', 'Slot', 'Embedded Form', 'Signature',
  'Rich Text', 'Matrix', 'Table', 'Repeater', 'QR Code',
];

const ONLY = process.env.AUDIT_ONLY?.split(',');
for (const label of PALETTE.filter((l) => !ONLY || ONLY.includes(l))) {
  test(label, async ({ page }) => {
    const file = join(OUT, `${label.replace(/[^A-Za-z]+/g, '-')}.jsonl`);
    const log = (o: Record<string, unknown>) => appendFileSync(file, JSON.stringify({ field: label, ...o }) + '\n');
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
    page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`));

    await page.addInitScript((key) => {
      if (!sessionStorage.getItem('audit-cleared')) {
        localStorage.removeItem(key);
        sessionStorage.setItem('audit-cleared', '1');
      }
    }, DRAFT);
    await page.goto('/builder');
    const item = page.locator('.kwf-palette-item').filter({ hasText: new RegExp(`^\\d*${label.replace(/[.*+?^${}()|[\]\\&]/g, '\\$&')}$`) }).first();
    await item.waitFor({ timeout: 30_000 });
    await item.click();
    await settle(page);

    const props = page.locator('.kwf-builder-properties');
    const idInput = props.getByLabel('ID', { exact: true });
    const id = (await idInput.count()) ? await idInput.inputValue() : '';
    const selectedType = id ? JSON.parse((await fieldJson(page, id)).field || '{}').type : undefined;
    log({ kind: 'added', id, selectedType });
    if (!id) {
      log({ kind: 'problem', what: 'no field selected after adding' });
      return;
    }

    for (const tab of TABS) {
      const tabButton = props.getByRole('tab', { name: tab });
      if (!(await tabButton.count())) {
        log({ kind: 'problem', tab, what: 'tab missing' });
        continue;
      }
      await tabButton.click();
      await settle(page);
      const content = props.locator('.kwf-properties-content');

      // Buttons that add something first (options, rules, actions, translations).
      const adders = content.locator('button').filter({ hasText: /^(\+\s*)?Add\b/i });
      const adderCount = await adders.count();
      for (let i = 0; i < Math.min(adderCount, 6); i++) {
        const b = adders.nth(i);
        if (!(await b.isVisible()) || (await b.isDisabled())) continue;
        const name = (await b.textContent())?.trim();
        const before = await fieldJson(page, id);
        await b.click().catch(() => undefined);
        await settle(page);
        const after = await fieldJson(page, id);
        log({ kind: 'control', tab, control: `button: ${name}`, changed: before.field !== after.field || before.form !== after.form });
      }

      // Translate: add a language first, which brings in a row per string.
      if (tab === 'Translate') {
        const add = content.getByLabel('Add a language');
        if (await add.count()) {
          await add.fill('es');
          await add.press('Enter');
          await settle(page);
          const rows = await content.locator('input[type=text]').count();
          log({ kind: 'translate', addedSpanish: true, rows });
        } else log({ kind: 'problem', tab, what: 'no Add a language input' });
      }

      // Then every input, select, textarea, checkbox and switch, in order,
      // re-queried each time, so a control a change brings in is tried too.
      const controls = content.locator('input:not([type=hidden]):not([type=file]), textarea, select, [role=switch], [role=checkbox]:not(input)');
      for (let i = 0; i < Math.min(await controls.count(), 60); i++) {
        const c = controls.nth(i);
        if (!(await c.isVisible().catch(() => false))) continue;
        const info = await c.evaluate((el) => {
          const e = el as HTMLInputElement;
          const lbl = e.getAttribute('aria-label') || (e.id && document.querySelector(`label[for="${CSS.escape(e.id)}"]`)?.textContent) || e.closest('label')?.textContent || e.getAttribute('placeholder') || e.name || '';
          return { tag: e.tagName.toLowerCase(), type: e.type, role: e.getAttribute('role'), label: lbl.trim().slice(0, 60), disabled: e.disabled, readOnly: e.readOnly, value: e.value };
        });
        if (info.disabled || info.readOnly) continue;
        if (/^(ID|Add a language|Translate into)$/.test(info.label)) continue;
        const before = await fieldJson(page, id);
        let action = '';
        try {
          if (info.tag === 'select') {
            const options = await c.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
            const next = options.find((v) => v !== info.value && v !== '') ?? options.find((v) => v !== info.value);
            if (next === undefined) continue;
            await c.selectOption(next);
            action = `select ${next}`;
          } else if (info.type === 'checkbox' || info.role === 'switch' || info.role === 'checkbox') {
            await c.click();
            action = 'toggle';
          } else if (info.type === 'color') {
            await c.fill('#123456');
            action = 'color';
          } else if (info.type === 'number' || info.type === 'range') {
            await c.fill(info.value === '3' ? '4' : '3');
            await c.press('Tab').catch(() => undefined);
            action = 'number';
          } else if (info.type === 'date') {
            await c.fill('2026-12-01');
            action = 'date';
          } else {
            const value = /url|link|href|src/i.test(info.label) ? 'https://example.com/qa' : /name|key/i.test(info.label) ? `qa_${i}` : `QA ${i}`;
            await c.fill(value);
            await c.press('Tab').catch(() => undefined);
            action = `type ${value}`;
          }
        } catch (e) {
          log({ kind: 'control', tab, control: `${info.tag}${info.type ? ':' + info.type : ''} ${info.label}`, error: String(e).slice(0, 200) });
          continue;
        }
        await settle(page);
        const after = await fieldJson(page, id);
        log({ kind: 'control', tab, control: `${info.tag}${info.type ? ':' + info.type : ''} ${info.label}`, action, changed: before.field !== after.field || before.form !== after.form });
        if (await page.locator('.kwf-properties-failed').count()) {
          log({ kind: 'problem', tab, what: `inspector failed after ${info.label}`, text: await page.locator('.kwf-properties-failed').innerText() });
          break;
        }
      }
      if (await page.locator('.kwf-properties-failed').count()) break;
    }

    // Canvas failures (an error boundary in place of the field).
    const canvasFailed = await page.locator('.kwf-canvas-fields [role=alert]').allInnerTexts();
    if (canvasFailed.length) log({ kind: 'canvas-alerts', texts: canvasFailed.slice(0, 5) });

    // axe on the canvas and the properties panel.
    await page.addScriptTag({ path: AXE });
    const axe = async (selector: string) =>
      page.evaluate(async (sel) => {
        const w = window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: Array<{ id: string; impact: string; nodes: Array<{ target: string[] }> }> }> } };
        const r = await w.axe.run({ include: [sel] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] });
        return r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`);
      }, selector);
    log({ kind: 'axe', where: 'canvas', violations: await axe('.kwf-canvas-form') });
    log({ kind: 'axe', where: 'inspector', violations: await axe('.kwf-builder-properties') });

    // Preview renders, and gets axe too.
    await page.getByRole('button', { name: 'Preview', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor({ timeout: 10_000 }).catch(() => undefined);
    if (await dialog.count()) {
      await settle(page);
      const failed = await dialog.locator('[role=alert]').allInnerTexts();
      log({ kind: 'preview', opened: true, alerts: failed.slice(0, 5), text: (await dialog.innerText()).slice(0, 300) });
      log({ kind: 'axe', where: 'preview', violations: await axe('.kwf-builder-preview') });
    } else {
      log({ kind: 'preview', opened: false });
    }
    log({ kind: 'errors', errors: errors.slice(0, 20) });
  });
}
