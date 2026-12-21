import { test, expect, type Page, type Locator } from '@playwright/test';

/**
 * Real pointer drag in the builder.
 *
 * @dnd-kit activates on a 5px pointer delta and tracks collisions against live
 * bounding boxes, so a drag has to be performed in real layout with real mouse
 * events. Every step below is deliberate:
 *
 *   - `mouse.move` twice mid-drag, not once. dnd-kit needs a `pointermove`
 *     past the activation constraint *before* the one that lands on the
 *     target, or the drop registers with no `over` and nothing happens.
 *   - a small step first, to cross the 5px threshold near the source.
 *   - `steps` on the long move, so intermediate positions fire collision
 *     detection rather than teleporting.
 */

const PALETTE_ITEM = '.kwf-palette-item';
const CANVAS_FIELD = '.kwf-canvas-field';

async function openBuilder(page: Page) {
  // Start from a known-empty canvas: the builder autosaves to localStorage, so
  // a previous test's fields would otherwise leak into this one.
  await page.addInitScript(() => window.localStorage.removeItem('kraftwizard.forms.builder.draft'));
  await page.goto('/builder');
  await expect(page.locator(PALETTE_ITEM).first()).toBeVisible();
}

function paletteItem(page: Page, label: string): Locator {
  return page
    .locator(PALETTE_ITEM)
    .filter({ hasText: new RegExp(`^${label}$`) })
    .first();
}

/**
 * Where on the target to release. A drop on a field's upper half inserts
 * before it and on its lower half after it, so a reorder has to aim.
 */
type DropPoint = 'center' | 'upper' | 'lower';
const DROP_FRACTION: Record<DropPoint, number> = { center: 0.5, upper: 0.25, lower: 0.75 };

/** Press, cross the activation threshold, travel, and release. */
async function dragTo(page: Page, source: Locator, target: Locator, at: DropPoint = 'center') {
  const from = await source.boundingBox();
  if (!from) throw new Error('drag source has no layout box');

  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  // Past dnd-kit's 5px activation constraint, still near the source.
  await page.mouse.move(start.x + 12, start.y + 12, { steps: 4 });

  // Measure the target *after* the drag has started, not before. Lifting an
  // item makes the sortable list reflow, so a box read beforehand can be
  // hundreds of pixels stale by the time the pointer arrives — which is how a
  // short container ends up missed while a taller one still overlaps. A user
  // aims at where the target is now, and so does this.
  const to = await target.boundingBox();
  if (!to) throw new Error('drag target has no layout box');
  const end = { x: to.x + to.width / 2, y: to.y + to.height * DROP_FRACTION[at] };

  await page.mouse.move(end.x, end.y, { steps: 12 });
  // A second move at the destination: the collision detected on the final
  // frame is what the drop handler reads.
  await page.mouse.move(end.x, end.y + 1, { steps: 2 });
  await page.mouse.up();
}

test.describe('drag and drop', () => {
  test('drags a component from the palette onto the canvas', async ({ page }) => {
    await openBuilder(page);

    const canvas = page.locator('.kwf-canvas-form');
    await expect(page.locator(CANVAS_FIELD)).toHaveCount(0);

    await dragTo(page, paletteItem(page, 'Email'), canvas);

    await expect(page.locator(CANVAS_FIELD)).toHaveCount(1);
    await expect(page.locator(CANVAS_FIELD).first()).toContainText('Email');
  });

  test('reorders two fields on the canvas', async ({ page }) => {
    await openBuilder(page);

    // Click-to-add rather than dragging: this test is about *reordering*, and
    // seeding by drag would make a setup failure look like a reorder failure.
    await paletteItem(page, 'Email').click();
    await paletteItem(page, 'Phone').click();
    await expect(page.locator(CANVAS_FIELD)).toHaveCount(2);

    const labels = () => page.locator(`${CANVAS_FIELD} label`).allTextContents();
    expect(await labels()).toEqual(['Email', 'Phone']);

    // Drop the second onto the upper half of the first: it lands before it.
    await dragTo(
      page,
      page.locator(CANVAS_FIELD).nth(1),
      page.locator(CANVAS_FIELD).nth(0),
      'upper'
    );

    await expect.poll(async () => (await labels()).join(',')).toBe('Phone,Email');
  });

  test('drops after a field when released on its lower half', async ({ page }) => {
    // Every drop used to insert before its target, whichever half it was
    // released on, so nothing could be placed directly after a field.
    await openBuilder(page);

    for (const label of ['Email', 'Phone', 'URL']) await paletteItem(page, label).click();
    await expect(page.locator(CANVAS_FIELD)).toHaveCount(3);

    const labels = () => page.locator(`${CANVAS_FIELD} label`).allTextContents();

    await dragTo(
      page,
      page.locator(CANVAS_FIELD).nth(0),
      page.locator(CANVAS_FIELD).nth(1),
      'lower'
    );

    await expect.poll(async () => (await labels()).join(',')).toBe('Phone,Email,Website');
  });

  // Every container type, not just one. The sortable card and the container
  // droppable used to share a DOM node, so dnd-kit's collision detection tied
  // between them and the sortable won — dropping onto a Panel inserted a
  // *sibling* instead of nesting. The container's body is now its own drop
  // region, which both fixes the tie and gives the right semantics.
  for (const container of ['Panel', 'Container', 'Card']) {
    test(`drags a field into a ${container}`, async ({ page }) => {
      await openBuilder(page);

      await paletteItem(page, container).click();
      // Deselect, or click-to-add would nest into the selected container and
      // this would pass without testing the drag at all.
      await page.keyboard.press('Escape');
      await paletteItem(page, 'Email').click();
      await expect(page.locator(CANVAS_FIELD)).toHaveCount(2);

      await dragTo(
        page,
        page.locator(CANVAS_FIELD).filter({ hasText: 'Email' }).last(),
        page.locator('.kwf-canvas-container-body').first()
      );

      // Nesting shows up in the saved schema, which is what actually matters —
      // the visual result is a consequence of it. The Email field itself is
      // inside the container, and the container is all that is left at the
      // root: "some field has children" passed for the wrong field too.
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const raw = window.localStorage.getItem('kraftwizard.forms.builder.draft');
            if (!raw) return '';
            type Node = { type: string; children?: Node[] };
            const fields = (JSON.parse(raw).fields ?? []) as Node[];
            return fields.map((f) => `${f.type}[${(f.children ?? []).map((c) => c.type).join(',')}]`).join(' ');
          })
        )
        .toMatch(/^\w+\[email\]$/);
    });
  }

  test('two half-width fields share a row', async ({ page }) => {
    await openBuilder(page);
    await paletteItem(page, 'Text').click();
    await page.keyboard.press('Escape');
    await paletteItem(page, 'Email').click();

    // Set both to Half through the Style tab, the way a user would.
    for (const index of [0, 1]) {
      await page.locator(CANVAS_FIELD).nth(index).click();
      await page.getByRole('tab', { name: 'Style' }).click();
      await page.getByLabel('Width', { exact: true }).selectOption('6');
    }

    // Same top edge, different left edge: side by side, not stacked.
    const first = await page.locator(CANVAS_FIELD).nth(0).boundingBox();
    const second = await page.locator(CANVAS_FIELD).nth(1).boundingBox();
    expect(first && second).toBeTruthy();
    expect(Math.round(first!.y)).toBe(Math.round(second!.y));
    expect(second!.x).toBeGreaterThan(first!.x + first!.width - 1);
  });

  /** The saved form's structure: each field's type, with its children's in brackets. */
  const structure = (page: Page) =>
    page.evaluate(() => {
      const raw = window.localStorage.getItem('kraftwizard.forms.builder.draft');
      if (!raw) return '';
      type Node = { type: string; children?: Node[] };
      const show = (nodes: Node[]): string => nodes.map((n) => (n.children?.length ? `${n.type}[${show(n.children)}]` : n.type)).join(',');
      return show((JSON.parse(raw).fields ?? []) as Node[]);
    });

  async function halfWidth(page: Page, count: number) {
    for (let index = 0; index < count; index++) {
      await page.locator(CANVAS_FIELD).nth(index).click();
      await page.getByRole('tab', { name: 'Style' }).click();
      await page.getByLabel('Width', { exact: true }).selectOption('6');
    }
  }

  test('fills each column of a Columns block, and moves a field from one column to the other', async ({ page }) => {
    await openBuilder(page);
    await paletteItem(page, 'Columns').click();
    await page.keyboard.press('Escape');
    await paletteItem(page, 'Text').click();
    await page.keyboard.press('Escape');
    await paletteItem(page, 'Email').click();
    await page.keyboard.press('Escape');

    const field = (label: string) => page.locator(CANVAS_FIELD).filter({ hasText: label }).last();
    // Each column's own drop region, inside the Columns block's.
    const column = (index: number) => page.locator('.kwf-canvas-container-body .kwf-canvas-container-body').nth(index);

    await dragTo(page, field('Text Field'), column(0));
    await expect.poll(() => structure(page)).toBe('columnGroup[column[text],column],email');
    await dragTo(page, field('Email'), column(1));
    await expect.poll(() => structure(page)).toBe('columnGroup[column[text],column[email]]');

    // Side by side on the canvas: the columns' first fields share a top edge.
    const text = await field('Text Field').boundingBox();
    const email = await field('Email').boundingBox();
    expect(Math.abs(text!.y - email!.y)).toBeLessThan(2);
    expect(email!.x).toBeGreaterThan(text!.x + text!.width - 1);

    // From the second column to below the field in the first.
    await dragTo(page, field('Email'), field('Text Field'), 'lower');
    await expect.poll(() => structure(page)).toBe('columnGroup[column[text,email],column]');
  });

  test('two half-width fields swap places in their row', async ({ page }) => {
    await openBuilder(page);
    await paletteItem(page, 'Email').click();
    await page.keyboard.press('Escape');
    await paletteItem(page, 'Phone').click();
    await halfWidth(page, 2);
    await page.keyboard.press('Escape');

    const labels = () => page.locator(`${CANVAS_FIELD} label`).allTextContents();
    await expect.poll(async () => (await labels()).join(',')).toBe('Email,Phone');

    // Phone onto Email's upper half: before it, and still in the one row.
    await dragTo(page, page.locator(CANVAS_FIELD).nth(1), page.locator(CANVAS_FIELD).nth(0), 'upper');
    await expect.poll(async () => (await labels()).join(',')).toBe('Phone,Email');
    const first = await page.locator(CANVAS_FIELD).nth(0).boundingBox();
    const second = await page.locator(CANVAS_FIELD).nth(1).boundingBox();
    expect(Math.round(first!.y)).toBe(Math.round(second!.y));
    expect(second!.x).toBeGreaterThan(first!.x);
  });

  test('the canvas takes a phone’s width, where a half-width row stacks as it will on one', async ({ page }) => {
    // Canvas width set only the preview's size, so the canvas stayed as wide
    // whichever device was chosen.
    await openBuilder(page);
    await paletteItem(page, 'Email').click();
    await page.keyboard.press('Escape');
    await paletteItem(page, 'Phone').click();
    await halfWidth(page, 2);
    await page.keyboard.press('Escape');

    const form = page.locator('.kwf-canvas-form');
    const boxes = async () => [await page.locator(CANVAS_FIELD).nth(0).boundingBox(), await page.locator(CANVAS_FIELD).nth(1).boundingBox()];

    await page.getByRole('button', { name: 'Mobile view (375px)' }).click();
    await expect.poll(async () => Math.round((await form.boundingBox())!.width)).toBe(375);
    await expect.poll(async () => { const [a, b] = await boxes(); return b!.y > a!.y + a!.height - 1; }).toBe(true);

    await page.getByRole('button', { name: 'Desktop view (1200px)' }).click();
    await expect.poll(async () => { const [a, b] = await boxes(); return Math.round(a!.y) === Math.round(b!.y); }).toBe(true);
  });

  test('the drop indicator appears on the hovered field', async ({ page }) => {
    await openBuilder(page);

    await paletteItem(page, 'Email').click();
    await paletteItem(page, 'Phone').click();

    const first = page.locator(CANVAS_FIELD).nth(0);
    const second = page.locator(CANVAS_FIELD).nth(1);
    const from = await second.boundingBox();
    if (!from) throw new Error('no layout box');

    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 });
    // The target is measured once the drag has started, as `dragTo` does:
    // lifting a field reflows the list, so a box read before can be stale.
    const box = await first.boundingBox();
    if (!box) throw new Error('no layout box');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.2, { steps: 12 });

    // Mid-drag: the line marks where the field will land — above the field
    // on its upper half, below it on its lower half.
    await expect(page.locator('.kwf-canvas-drop-line')).toBeVisible();
    await expect(page.locator('.kwf-canvas-drop-line--after')).toHaveCount(0);

    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8, { steps: 4 });
    await expect(page.locator('.kwf-canvas-drop-line--after')).toBeVisible();

    await page.mouse.up();
    await expect(page.locator('.kwf-canvas-drop-line')).toHaveCount(0);
  });

  test('reorders with the keyboard from a field’s drag handle', async ({ page }) => {
    // Keyboard drags had no handle — Enter on the card started a drag rather
    // than selecting it — and every keyboard drop landed *before* its target,
    // so moving a field down one place left it where it was.
    await openBuilder(page);
    for (const label of ['Email', 'Phone', 'URL']) await paletteItem(page, label).click();
    await expect(page.locator(CANVAS_FIELD)).toHaveCount(3);
    await page.keyboard.press('Escape');

    const labels = () => page.locator(`${CANVAS_FIELD} label`).allTextContents();

    // Tab to the card, select it, then tab to its drag handle.
    await page.getByRole('group', { name: 'Email' }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Drag Email' })).toBeFocused();

    // Each key waits for what a screen reader would hear — the fields' names,
    // not their ids — as a user listening to it would. dnd-kit starts
    // listening for the arrow keys a tick after a drag starts, so an arrow
    // pressed in the same instant as the pickup goes nowhere; no person is
    // that quick, but a test is.
    const heard = page.locator('[id^="DndLiveRegion"]');
    await page.keyboard.press('Space');
    await expect(heard).toHaveText('Picked up Email.');
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    await page.keyboard.press('ArrowDown');
    await expect(heard).toHaveText('Email will go after Phone.');
    await page.keyboard.press('Space');
    await expect(heard).toHaveText('Email was dropped after Phone.');

    await expect.poll(async () => (await labels()).join(',')).toBe('Phone,Email,Website');
    // Focus stays on the field that moved.
    await expect(page.getByRole('button', { name: 'Drag Email' })).toBeFocused();
  });
});
