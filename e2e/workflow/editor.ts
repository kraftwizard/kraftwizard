import { expect, type Locator, type Page } from '@playwright/test';
import type { FixtureControl } from './fixture/control';

/** The fixture's state as the specs read it: what `onSave` was given. */
export type Saves = FixtureControl['saves'];

/** Opens the fixture page with the editor on the small workflow, in one theme. */
export async function openEditor(page: Page, theme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(theme === 'dark' ? '/?theme=dark' : '/');
  await expect(step(page, 'Start')).toBeVisible();
  await expect(step(page, 'Remember the greeting')).toBeVisible();
  await expect(saveButton(page)).toHaveAccessibleName('Saved');
}

export const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Workflow toolbar' });
export const canvas = (page: Page) => page.getByRole('application', { name: /^Workflow canvas/ });
export const inspector = (page: Page) => page.getByRole('complementary', { name: 'Step settings' });
export const runPanel = (page: Page) => page.getByRole('region', { name: 'Test run' });
export const library = (page: Page) => page.getByRole('complementary', { name: 'Builder panel' });

/** A step on the canvas, by its name: React Flow names the node "<name>, <step type>". */
export const step = (page: Page, name: string) => canvas(page).getByRole('group', { name: new RegExp(`^${escape(name)}, `) });

/** A connection on the canvas, from one step to another, by their names. */
export const connection = (page: Page, from: string, to: string) => canvas(page).getByRole('group', { name: `Connection from ${from} to ${to}`, exact: true });
export const connections = (page: Page) => canvas(page).getByRole('group', { name: /^Connection from / });

/** The toolbar's Save button: named "Save" with unsaved changes, "Saved" without. */
export const saveButton = (page: Page) => toolbar(page).getByRole('button', { name: /^Sav(e|ed)$/ });
/** The toolbar's live status: "Unsaved changes", "Saving…" or nothing. */
export const saveStatus = (page: Page) => toolbar(page).locator('.kwwb-dirty[role="status"]');

export const fixture = {
  saves: (page: Page): Promise<Saves> => page.evaluate(() => window.fixture.saves),
  nextSave: (page: Page, mode: FixtureControl['nextSave']) => page.evaluate((m) => void (window.fixture.nextSave = m), mode),
  release: (page: Page) => page.evaluate(() => window.fixture.release()),
};

/** The centre of an element on screen, for the real mouse. */
export async function centre(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${locator} has no box`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Waits for an element to stop moving: opening a panel animates the editor's
 * columns, and a point read part-way through lands somewhere else.
 */
export async function settled(locator: Locator) {
  let last = '';
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await locator.boundingBox());
        const still = box === last;
        last = box;
        return still;
      },
      { intervals: [50, 100, 100, 100, 200] }
    )
    .toBe(true);
}

/** Presses down at one point, moves there in small steps as a hand would, and lets go at the other. */
export async function mouseDrag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 4, from.y + 4, { steps: 2 });
  await page.mouse.move(to.x, to.y, { steps: 15 });
  await page.mouse.up();
}

/** A settings field in the inspector, by its label. Fields that take {{ }} variables are comboboxes. */
export const field = (page: Page, label: string, role: 'textbox' | 'combobox' = 'textbox') => inspector(page).getByRole(role, { name: label, exact: true });

/** Changes a settings field of the selected step, as typing would. */
export async function setField(f: Locator, value: string) {
  await f.fill(value);
  await expect(f).toHaveValue(value);
}

/** Selects a step by clicking it on the canvas, as a person would. */
export async function select(page: Page, name: string) {
  await step(page, name).locator('.kwwb-node-text').click();
  await expect(inspector(page).getByRole('textbox', { name: 'Step name' })).toHaveValue(name);
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
