import { test, expect, type Page } from '@playwright/test';
import { step } from './editor';

/**
 * The toolbar at every width: at 648 px its labels pushed Publish 39 px past
 * the editor's edge, where nothing could reach it. It folds instead, whatever
 * the language's label lengths, and Test run and Publish stay.
 */

async function open(page: Page, width: number, query = '') {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/?publish=1${query}`);
  await expect(step(page, 'Start').or(page.locator('.react-flow__node').first())).toBeVisible();
}

/** By class: its accessible name changes with the language. */
const toolbar = (page: Page) => page.locator('.kwwb-toolbar');
const publish = (page: Page) => toolbar(page).locator('.kwwb-publish');
const testRun = (page: Page) => toolbar(page).locator('.kwwb-run-btn');

/** A control entirely inside the page's width. */
async function expectInView(control: ReturnType<typeof publish>, width: number) {
  await expect(control).toBeVisible();
  const box = (await control.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
}

for (const width of [600, 768]) {
  test(`at ${width} px Publish is on screen and publishes`, async ({ page }) => {
    await open(page, width);
    await expectInView(publish(page), width);
    await publish(page).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Publish', exact: true }).last().click();
    await expect.poll(() => page.evaluate(() => window.fixture.publishes.length)).toBe(1);
  });

  test(`at ${width} px the keyboard reaches Publish`, async ({ page }) => {
    await open(page, width);
    await publish(page).focus();
    await expect(publish(page)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

for (const [language, query] of [['English', ''], ['Spanish', '&locale=es']]) {
  test(`in ${language}, Test run and Publish are on screen from 340 to 1100 px`, async ({ page }) => {
    await open(page, 1100, query);
    // Up and down: it has to unfold again too.
    for (const width of [1100, 1000, 950, 900, 850, 800, 768, 700, 690, 660, 648, 640, 600, 550, 500, 420, 340, 500, 648, 900]) {
      await page.setViewportSize({ width, height: 800 });
      await expect.poll(() => toolbar(page).evaluate((bar) => bar.scrollWidth <= bar.clientWidth || bar.dataset.fold!.includes('6')), { message: `fits at ${width}` }).toBe(true);
      await expectInView(publish(page), width);
      await expectInView(testRun(page), width);
    }
  });
}

test('what the toolbar folds away is in the … menu, and works', async ({ page }) => {
  await open(page, 660);
  await expect(toolbar(page).getByRole('button', { name: /^Fit the/ })).toBeHidden();
  await toolbar(page).getByRole('button', { name: 'More' }).click();
  await expect(page.getByRole('menuitem', { name: /^Redo/ })).toBeVisible();
  await page.getByRole('menuitem', { name: /^Zoom in/ }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('with room to spare nothing is folded', async ({ page }) => {
  await open(page, 1400);
  await expect(toolbar(page).getByRole('button', { name: 'Reset zoom to 100%' })).toBeVisible();
  expect(await toolbar(page).evaluate((bar) => bar.dataset.fold)).toBe('');
});

test.describe('the run inspector’s header', () => {
  /** What's wrong with the header's actions at this width: covered, cut off or outside the toolbar. */
  const problems = (page: Page) =>
    page.locator('.kwwb-inspect .kwwb-toolbar').evaluate((bar) => {
      const box = bar.getBoundingClientRect();
      const zoom = bar.querySelector('.kwwb-zoom')?.getBoundingClientRect();
      const out: string[] = [];
      for (const button of bar.querySelectorAll<HTMLElement>('.kwwb-actions button')) {
        const name = button.getAttribute('aria-label');
        const r = button.getBoundingClientRect();
        if (r.width === 0) out.push(`${name} isn't shown`);
        // Regression: the zoom controls drew over the end of Export JSON.
        if (zoom?.width && r.left < zoom.right && zoom.left < r.right) out.push(`${name} is under the zoom`);
        if (button.scrollWidth > button.clientWidth) out.push(`${name} is cut off`);
        if (bar.scrollWidth <= bar.clientWidth && (r.left < box.left || r.right > box.right)) out.push(`${name} is outside the toolbar`);
      }
      return out;
    });

  for (const [language, query] of [['English', ''], ['Spanish', '&locale=es']]) {
    test(`in ${language}, nothing covers its actions from 340 to 1400 px`, async ({ page }) => {
      await page.setViewportSize({ width: 1400, height: 800 });
      await page.goto(`/?inspector=1${query}`);
      await expect(page.locator('.kwwb-actions [data-run-act="export"]')).toBeVisible();
      for (const width of [1400, 1200, 1100, 1000, 950, 900, 850, 800, 768, 700, 648, 600, 500, 420, 340, 648, 1100]) {
        await page.setViewportSize({ width, height: 800 });
        await expect.poll(() => problems(page), { message: `at ${width}` }).toEqual([]);
      }
    });
  }

  test('once its zoom buttons fold away, the keys still zoom, and a narrow one keeps Fit', async ({ page }) => {
    await page.setViewportSize({ width: 800, height: 800 });
    await page.goto('/?inspector=1');
    const zoom = page.locator('.kwwb-inspect .kwwb-zoom');
    const viewport = page.locator('.kwwb-inspect .react-flow__viewport');
    /** The zoom once it stops animating, since each key starts from the zoom it finds. */
    const scale = () =>
      viewport.evaluate(async (el) => {
        const read = () => new DOMMatrix(getComputedStyle(el).transform).a;
        for (let last = NaN, still = 0; still < 3; ) {
          await new Promise(requestAnimationFrame);
          still = read() === last ? still + 1 : 0;
          last = read();
        }
        return read();
      });
    await expect(zoom).toBeHidden();
    const before = await scale();
    expect(before).toBeGreaterThan(0);
    await page.locator('.kwwb-inspect [data-run-act="export"]').focus();
    await page.keyboard.press('-');
    await expect.poll(scale).toBeCloseTo(before / 1.2, 2);
    await page.keyboard.press('+');
    await expect.poll(scale).toBeCloseTo(before, 2);
    await page.keyboard.press('-');
    await expect.poll(scale).toBeCloseTo(before / 1.2, 2);
    await page.keyboard.press('0');
    await expect.poll(scale).toBeCloseTo(1, 2);

    await page.setViewportSize({ width: 560, height: 800 });
    await expect(zoom.locator('[data-act="fit"]')).toBeVisible();
  });
});

test.describe('nothing slides as a page loads', () => {
  /** Records every CSS transition that starts, from before the page's first script. */
  const watch = (page: Page) =>
    page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { kwTransitions: string[] }).kwTransitions = seen;
      document.addEventListener('transitionrun', (e) => seen.push((e.target as Element).className), true);
    });
  const transitions = (page: Page) => page.evaluate(() => (window as unknown as { kwTransitions: string[] }).kwTransitions.join(' '));
  /** Past the frames a measured layout could still change in. */
  const settle = (page: Page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

  for (const width of [390, 768]) {
    test(`the editor starts in its layout for ${width} px, and its panels still slide after`, async ({ page }) => {
      await watch(page);
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(step(page, 'Start')).toBeAttached();
      await settle(page);
      expect(await transitions(page)).not.toMatch(/kwwb-(insp|panel|body|scrim)/);

      await step(page, 'Start').click();
      await toolbar(page).getByRole('button', { name: 'Properties' }).click();
      await expect.poll(() => transitions(page)).toMatch(/kwwb-insp/);
    });
  }

  test('the run inspector does too, and its details still slide up after', async ({ page }) => {
    await watch(page);
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto('/?inspector=1');
    await expect(page.locator('.kwwb-inspect .kwwb-toolbar')).toBeVisible();
    await settle(page);
    expect(await transitions(page)).not.toMatch(/kwwb-(insp|body|scrim)/);

    await page.getByRole('button', { name: 'Details' }).click();
    await expect.poll(() => transitions(page)).toMatch(/kwwb-insp/);
  });
});
