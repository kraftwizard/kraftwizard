import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Which stylesheet wins where (F-29, LAY-01). Rules in a cascade layer lose
 * to every rule outside one, so the plain `styles.css` stays unlayered: a
 * host's global `button {}` or `input {}` must not restyle a form. A Tailwind
 * v4 host puts its preflight in `@layer base` and its utilities in
 * `@layer utilities`, where they lost to the form's unlayered rules: a
 * `bg-*` on a field did nothing. `styles.layer.css` sits in `kwf`, after
 * `base` and before `utilities`. jsdom has no cascade layers, so only a
 * browser can say.
 */

const css = (file: string, pkg = 'components') => readFileSync(join(__dirname, '..', 'packages', pkg, 'dist', file), 'utf8');

const schema = {
  id: 'cascade',
  version: '1.0.0',
  fields: [{ id: 'email', name: 'email', type: 'text', className: 'host-ring', props: { label: 'Email' } }],
};
// A real form's markup, rendered by the built packages in a Node process of
// its own: Playwright rewrites React elements made in a test file.
const form = execFileSync(
  process.execPath,
  [
    '-e',
    `const { createElement } = require('react');
     const { renderToStaticMarkup } = require('react-dom/server');
     const { KraftForm } = require('@kraftwizard/forms-core');
     require('@kraftwizard/forms-components').registerAllComponents();
     process.stdout.write(renderToStaticMarkup(createElement(KraftForm, { schema: ${JSON.stringify(schema)} })));`,
  ],
  { cwd: join(__dirname, '..'), encoding: 'utf8' }
);

/** Plain host CSS, as an app with a reset or global element styles has. */
const PLAIN_HOST = 'button { background: rgb(255, 0, 0); } input { border: 7px solid rgb(0, 255, 0); }';
/** A Tailwind v4 host's shape: its preflight in `base`, its utilities in `utilities`. */
const TAILWIND_V4_HOST = `@layer theme, base, components, utilities;
@layer base { *, ::before, ::after { box-sizing: border-box; border: 0 solid; margin: 0; padding: 0; } button { background-color: transparent; } }
@layer utilities { .host-ring input { background-color: rgb(1, 2, 3); } }`;

async function show(page: Page, ...sheets: string[]) {
  await page.setContent(`<!doctype html><html><head>${sheets.map((s) => `<style>${s}</style>`).join('')}</head><body>${form}</body></html>`);
}
const style = (page: Page, selector: string, property: string) =>
  page.locator(selector).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

test.describe('the forms stylesheets (F-29)', () => {
  test('a field has one solid border on every side, on a host with no reset', async ({ page }) => {
    // `border` sets only a width; a text input kept the browser's `inset`,
    // darker on its top and left than its bottom and right.
    for (const sheet of ['styles.css', 'styles.layer.css']) {
      await show(page, css(sheet));
      for (const side of ['top', 'right', 'bottom', 'left']) {
        expect(await style(page, 'input', `border-${side}-style`), `${sheet} ${side}`).toBe('solid');
        expect(await style(page, 'input', `border-${side}-width`), `${sheet} ${side}`).toBe('1px');
      }
      expect(await style(page, 'input', 'border-top-color'), sheet).toBe(await style(page, 'input', 'border-bottom-color'));
    }
  });

  test('styles.css beats a host’s plain button {} and input {}', async ({ page }) => {
    await show(page, css('styles.css'), PLAIN_HOST);
    expect(await style(page, '.kwf-form-submit button', 'background-color')).not.toBe('rgb(255, 0, 0)');
    expect(await style(page, 'input', 'border-top-width')).toBe('1px');
  });

  test('styles.layer.css lets a Tailwind v4 host’s utility on a field win, and keeps its own look over the preflight', async ({ page }) => {
    // Imported first, as the README says, so its order statement places `kwf`.
    await show(page, css('styles.layer.css'), TAILWIND_V4_HOST);
    expect(await style(page, 'input', 'background-color')).toBe('rgb(1, 2, 3)');
    // The preflight's `border: 0` and transparent buttons stay below the form's rules.
    expect(await style(page, 'input', 'border-top-width')).toBe('1px');
    expect(await style(page, '.kwf-form-submit button', 'background-color')).not.toBe('rgba(0, 0, 0, 0)');
  });

  test('ship a layered copy of the plain stylesheet, the components’ and the designer’s', () => {
    for (const pkg of ['components', 'builder']) {
      const dist = join(__dirname, '..', 'packages', pkg, 'dist');
      const plain = readFileSync(join(dist, 'styles.css'), 'utf8').trim();
      expect(readFileSync(join(dist, 'styles.layer.css'), 'utf8'), pkg).toBe(`@layer theme, base, kwf, components, utilities;\n@layer kwf{${plain}}\n`);
    }
  });

  test('with styles.css, the same utility loses: what styles.layer.css is for', async ({ page }) => {
    await show(page, css('styles.css'), TAILWIND_V4_HOST);
    expect(await style(page, 'input', 'background-color')).not.toBe('rgb(1, 2, 3)');
  });
});

/** Markup for a schema, rendered by the built packages in a Node process of its own. */
const markup = (schema: unknown) =>
  execFileSync(
    process.execPath,
    [
      '-e',
      `const { createElement } = require('react');
       const { renderToStaticMarkup } = require('react-dom/server');
       const { KraftForm } = require('@kraftwizard/forms-core');
       require('@kraftwizard/forms-components').registerAllComponents();
       process.stdout.write(renderToStaticMarkup(createElement(KraftForm, { schema: ${JSON.stringify(schema)} })));`,
    ],
    { cwd: join(__dirname, '..'), encoding: 'utf8' }
  );

test.describe('fields side by side', () => {
  const sideBySide = markup({
    id: 'widths',
    version: '1.0.0',
    fields: [
      { id: 'first', name: 'first', type: 'text', props: { label: 'First name', columnSpan: 6 } },
      { id: 'last', name: 'last', type: 'text', props: { label: 'Last name', columnSpan: 6 } },
      {
        id: 'box',
        type: 'container',
        props: { layout: 'row' },
        children: [
          { id: 'city', name: 'city', type: 'text', props: { label: 'City', columnSpan: 8 } },
          { id: 'zip', name: 'zip', type: 'text', props: { label: 'ZIP', columnSpan: 4 } },
        ],
      },
    ],
  });
  const tops = async (page: Page, width: number) => {
    await page.setContent(`<!doctype html><html><head><style>${css('styles.css')}</style></head><body><div style="width:${width}px">${sideBySide}</div></body></html>`);
    const top = (label: string) => page.getByLabel(label).evaluate((el) => Math.round(el.getBoundingClientRect().top));
    return { first: await top('First name'), last: await top('Last name'), city: await top('City'), zip: await top('ZIP') };
  };

  test('stay side by side on a wide form, and stack where the form is phone-narrow', async ({ page }) => {
    // Their 12-column spans held at any width, so three fields on a phone were
    // a third of it each, their placeholders cut to "S…".
    const wide = await tops(page, 900);
    expect(wide.last).toBe(wide.first);
    expect(wide.zip).toBe(wide.city);
    const narrow = await tops(page, 340);
    expect(narrow.last).toBeGreaterThan(narrow.first);
    expect(narrow.zip).toBeGreaterThan(narrow.city);
  });
});

test.describe('a host’s side panel in the designer', () => {
  const main = (classes: string, content: string) =>
    `<!doctype html><html><head><style>${css('styles.css', 'builder')}</style></head><body style="margin:0"><div class="kwf-builder" style="height:400px;width:800px"><div class="kwf-builder-main ${classes}" style="position:relative"><div id="canvas" style="flex:1"></div><div class="kwf-builder-host-panel">${content}</div></div></div></body></html>`;
  const panel = (page: Page) => page.locator('.kwf-builder-host-panel');
  const SHOWN = '<div style="width:300px;height:100%">Panel</div>';
  const HIDDEN = '<div style="display:none;width:300px">Panel</div>';

  test('takes the width of what it shows, docked', async ({ page }) => {
    await page.setContent(main('', SHOWN));
    expect((await panel(page).boundingBox())?.width).toBe(300);
    expect((await page.locator('#canvas').boundingBox())?.width).toBe(500);
  });

  test('takes no width with its content hidden, docked, and the canvas has the room', async ({ page }) => {
    await page.setContent(main('', HIDDEN));
    expect((await panel(page).boundingBox())?.width ?? 0).toBe(0);
    expect((await page.locator('#canvas').boundingBox())?.width).toBe(800);
  });

  test('sits over the canvas where the designer is narrow, and hidden it catches nothing there', async ({ page }) => {
    await page.setContent(main('kwf-builder-main--right-drawer', SHOWN));
    expect((await page.locator('#canvas').boundingBox())?.width).toBe(800);
    expect(await panel(page).boundingBox()).toMatchObject({ width: 300, height: 400 });

    await page.setContent(main('kwf-builder-main--right-drawer', HIDDEN));
    expect((await panel(page).boundingBox())?.width ?? 0).toBe(0);
    expect(await panel(page).evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
    expect(await page.evaluate(() => document.elementFromPoint(795, 200)?.id)).toBe('canvas');
    expect(await page.locator('.kwf-drawer-scrim').count()).toBe(0);
  });
});
