// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { componentRegistry, registerFieldType, type FieldComponentProps, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';

/**
 * A keystroke costs the field it edits, not the whole form (F-07).
 *
 * The canvas subscribed to the whole schema and handed every card a
 * selection callback made from it; each card's position was a `findPath`
 * over the tree, once per card; and the canvas's form provider migrated,
 * fingerprinted and rebuilt its store from the new schema every time. A
 * keystroke in a label re-rendered every field on the canvas: 339 ms at 50
 * fields, and 200 fields never finished.
 *
 * The budget is relative work, which a loaded machine does not change: a
 * keystroke renders the field it edits and none of the 299 others. A
 * generous ceiling on the time, far above what the designer takes and far
 * below what it took (seconds per keystroke at this size), catches work
 * that grows with the form somewhere else.
 */

const FIELDS = 300;
/** The ceiling on the median keystroke at 300 fields, in ms: 20 to 90 under heavy load now, 500 to 2000 before. */
const CEILING_MS = 250;

/** Renders of the counted field type's component, by field id. */
const renders = new Map<string, number>();
const totalRenders = () => [...renders.values()].reduce((sum, n) => sum + n, 0);

beforeAll(() => {
  registerAllComponents();
  const text = componentRegistry.get('text')!;
  const Text = text.component;
  // The real text field, counted.
  registerFieldType({
    ...text,
    type: 'countedText',
    label: 'Counted text',
    component: (props: FieldComponentProps) => {
      renders.set(props.field.id, (renders.get(props.field.id) ?? 0) + 1);
      return <Text {...props} />;
    },
  });
});
afterAll(() => {
  componentRegistry.unregister('countedText');
});
afterEach(() => {
  cleanup();
  renders.clear();
});

const form = (n: number): FormSchema => ({
  id: `big-${n}`,
  version: '1',
  title: 'Big',
  fields: Array.from({ length: n }, (_, i) => ({
    id: `f${i}`,
    name: `f${i}`,
    type: 'countedText',
    props: { label: `Field ${i}` },
  })),
});

/** A designer on `n` fields with the first selected, and its Label box. */
function designer(n: number) {
  const store = createBuilderStore({ autosave: false });
  const { container } = render(<FormBuilder store={store} initialSchema={form(n)} />);
  act(() => store.getState().selectField('f0'));
  const root = container.querySelector<HTMLElement>('.kwf-builder')!;
  // Found by its <label> directly: `getByLabelText` over this many
  // elements takes longer than the whole test.
  const inspector = root.querySelector<HTMLElement>('.kwf-builder-properties')!;
  const caption = [...inspector.querySelectorAll('label')].find((each) => each.textContent?.trim() === 'Label')!;
  const label = (caption.control ?? document.getElementById(caption.htmlFor)) as HTMLInputElement;
  expect(label).toBeInstanceOf(HTMLInputElement);
  let typed = 'Field 0';
  const type = () => {
    typed += 'x';
    const started = performance.now();
    fireEvent.change(label, { target: { value: typed } });
    return performance.now() - started;
  };
  return { store, type, typed: () => typed };
}

const median = (times: number[]) => [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];

describe(`a keystroke in a label at ${FIELDS} fields`, () => {
  // One designer for both measures: mounting 300 real fields is the slow part.
  it(`renders the field it edits and none of the others, in well under ${CEILING_MS} ms`, () => {
    const { store, type, typed } = designer(FIELDS);
    // Every field drew once on mount.
    expect(renders.size).toBe(FIELDS);
    const times: number[] = [];
    for (let k = 0; k < 7; k++) {
      renders.clear();
      times.push(type());
      expect(store.getState().schema.fields[0].props?.label).toBe(typed());
      // The edited field again, and no other field at all.
      expect([...renders.keys()]).toEqual(['f0']);
      expect(totalRenders()).toBeLessThanOrEqual(2);
    }
    // The canvas shows the edit.
    expect(document.querySelector('[data-field-id="f0"]')).toHaveTextContent(typed());
    // The first keystroke also starts the undo history and enables Undo.
    expect(median(times.slice(1))).toBeLessThan(CEILING_MS);
  }, 120_000);
});
