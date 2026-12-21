import { test, expect, type Page } from '@playwright/test';
import { field, fixture, library, openEditor, runPanel, saveButton, select, setField, step, toolbar } from './editor';

/**
 * axe on the editor in a real browser, light and dark, with every default
 * rule on — colour contrast included, which jsdom can't compute.
 *
 * The contrast tokens aren't this test's to change, so the failures they
 * cause today are listed below by element and colours, and the test asserts
 * the list exactly: a new violation fails it, and so does one that's gone
 * (then delete its line). Nothing is skipped or turned off.
 */

const AXE = require.resolve('axe-core/axe.min.js');

// No transitions, so axe reads every colour at rest rather than part-way through a fade.
test.use({ contextOptions: { reducedMotion: 'reduce' } });
// A whole-editor axe scan takes seconds in WebKit, more on a loaded runner with one worker: with a
// state's own steps it went past the default 30 s (CI marked it flaky). The waits are all on conditions.
test.setTimeout(60_000);

type Theme = 'light' | 'dark';
type State = 'idle' | 'editing' | 'test run' | 'conflict' | Panel | Dialog | 'field error';
/** The builder panel's tabs, each open in turn (QA-01). */
type Panel = 'outline panel' | 'templates panel' | 'tests panel' | 'settings panel';
/** The editor's dialogs, open. */
type Dialog = 'test input dialog' | 'shortcuts dialog' | 'command palette';

interface AxeNode {
  target: string[];
  any: Array<{ data?: { fgColor?: string; bgColor?: string; contrastRatio?: number } | null }>;
}
interface AxeResult {
  violations: Array<{ id: string; impact: string | null; nodes: AxeNode[] }>;
}

/** The success green on its tint: 4.31:1, under the 4.5:1 WCAG AA asks of text this size. */
const SUCCESS_ON_TINT = '#13805b on #e3f4ec (4.31:1)';
/** The warning amber on its tint: 4.25:1. */
const WARNING_ON_TINT = '#a86200 on #fdf1dc (4.25:1)';

/** The link green on white: 4.3:1. */
const LINK_ON_WHITE = '#0d8a6e on #ffffff (4.3:1)';
/** In the dark theme, a trigger's kicker on a selected trigger's tint: 4.04:1. */
const KICKER_ON_TINT = '#766af1 on #1d1b35 (4.04:1)';
/** The toolbar's "All 2 steps ready" and the inspector's "Every step is configured and connected." */
const READY = [`color-contrast .kwwb-ready: ${SUCCESS_ON_TINT}`, `color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`];

/** Today's violations, by theme and by what's on screen. */
const KNOWN: Record<Theme, Record<State, string[]>> = {
  light: {
    // "All 2 steps ready" in the toolbar, and the inspector's "Every step is configured and connected."
    idle: [`color-contrast .kwwb-ready: ${SUCCESS_ON_TINT}`, `color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    // "1 needs attention" in the toolbar, and each of the inspector's problems: its text and its Show button.
    editing: [
      `color-contrast .kwwb-issue:nth-child(1) > button: ${WARNING_ON_TINT}`,
      `color-contrast .kwwb-issue:nth-child(1) > span: ${WARNING_ON_TINT}`,
      `color-contrast .kwwb-issue:nth-child(2) > button: ${WARNING_ON_TINT}`,
      `color-contrast .kwwb-issue:nth-child(2) > span: ${WARNING_ON_TINT}`,
      `color-contrast .kwwb-valid-text: ${WARNING_ON_TINT}`,
    ],
    // The toolbar's status again, and the run panel's "Passed" badge.
    'test run': [`color-contrast .kw-dot: ${SUCCESS_ON_TINT}`, `color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    conflict: [`color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    // With a panel open the inspector shows the workflow's status, as when nothing is selected.
    'outline panel': READY,
    'templates panel': READY,
    'tests panel': READY,
    'settings panel': READY,
    // A dialog covers the toolbar's status; the inspector's still shows.
    'test input dialog': [`color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    'shortcuts dialog': [`color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    // Start selected: its inspector's form link and docs link, in the link green.
    'command palette': [`color-contrast #kwwb-r0-start-wf-form > .kwwb-linkbtn: ${LINK_ON_WHITE}`, `color-contrast .kwwb-docs: ${LINK_ON_WHITE}`, `color-contrast .kwwb-valid-text: ${SUCCESS_ON_TINT}`],
    // The emptied setting's problem in the toolbar and the inspector, in the warning amber.
    'field error': [`color-contrast .kwwb-issue > button: ${WARNING_ON_TINT}`, `color-contrast .kwwb-issue > span: ${WARNING_ON_TINT}`, `color-contrast .kwwb-valid-text: ${WARNING_ON_TINT}`],
  },
  dark: {
    idle: [],
    editing: [],
    'test run': [],
    conflict: [],
    'outline panel': [],
    'templates panel': [],
    'tests panel': [],
    'settings panel': [],
    'test input dialog': [],
    // Start selected, behind the dialog.
    'shortcuts dialog': [`color-contrast .kwwb-node-kicker: ${KICKER_ON_TINT}`],
    'command palette': [],
    'field error': [],
  },
};

/** Brings the editor to one of the states checked. */
const STATES: Record<State, (page: Page) => Promise<void>> = {
  idle: async () => undefined,
  // The library open, and a new step selected with its problems in the inspector.
  editing: async (page) => {
    await page.getByRole('tab', { name: 'Steps' }).click();
    await library(page).getByRole('button', { name: /^Set variable / }).click();
    await expect(field(page, 'Step name')).toHaveValue('Set variable');
  },
  'test run': async (page) => {
    await select(page, 'Remember the greeting');
    await toolbar(page).getByRole('button', { name: 'Test run', exact: true }).click();
    await expect(runPanel(page).locator('.kwwb-line.is-success')).toHaveCount(2);
  },
  conflict: async (page) => {
    await select(page, 'Remember the greeting');
    await fixture.nextSave(page, 'conflict');
    await setField(field(page, 'Value *', 'combobox'), 'Mine');
    await saveButton(page).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Grace saved this workflow' })).toBeVisible();
  },
  'outline panel': (page) => panel(page, 'Outline'),
  'templates panel': (page) => panel(page, 'Templates'),
  'tests panel': (page) => panel(page, 'Tests'),
  'settings panel': (page) => panel(page, 'Settings'),
  'test input dialog': async (page) => {
    await page.getByRole('button', { name: 'Test input' }).click();
    await expect(page.getByRole('dialog', { name: 'Test input' })).toBeVisible();
  },
  'shortcuts dialog': async (page) => {
    await step(page, 'Start').locator('.kwwb-node-text').click();
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog')).toBeVisible();
  },
  'command palette': async (page) => {
    await step(page, 'Start').locator('.kwwb-node-text').click();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(page.getByRole('dialog')).toBeVisible();
  },
  // A required setting left empty: the field marked invalid, its error shown under it.
  'field error': async (page) => {
    await select(page, 'Remember the greeting');
    const value = field(page, 'Value *', 'combobox');
    await setField(value, '');
    await value.blur();
    await expect(value).toHaveAttribute('aria-invalid', 'true');
  },
};

/** Opens one of the builder panel's tabs. */
async function panel(page: Page, name: string) {
  await page.getByRole('tab', { name }).click();
  await expect(page.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true');
}

async function violations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  const result = await page.evaluate(() => (window as unknown as { axe: { run: (c: Document) => Promise<AxeResult> } }).axe.run(document));
  return result.violations
    .flatMap((v) =>
      v.nodes.map((n) => {
        const d = n.any.find((c) => c.data?.fgColor)?.data;
        return `${v.id} ${n.target.join(' ')}${d ? `: ${d.fgColor} on ${d.bgColor} (${d.contrastRatio}:1)` : ''}`;
      })
    )
    .sort();
}

for (const theme of ['light', 'dark'] as const) {
  for (const state of Object.keys(STATES) as State[]) {
    test(`${theme}, ${state}: axe finds only the known violations`, async ({ page }) => {
      await openEditor(page, theme);
      await STATES[state](page);
      expect(await violations(page)).toEqual(KNOWN[theme][state]);
    });
  }
}
