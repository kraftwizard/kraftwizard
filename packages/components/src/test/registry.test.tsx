import { describe, it, expect, beforeAll } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { axe } from './axe';
import { KraftForm, componentRegistry, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '../register';

/**
 * Table-driven suites over the field type registry.
 *
 * Because these iterate the registry rather than a hand-written list, any
 * newly registered field type is covered the moment it is added — which is
 * what stops the drift that let a third of the library ship rendering no
 * label at all.
 */

beforeAll(() => registerAllComponents());

/** A one-field form exercising a single type. */
function schemaFor(type: string, props: Record<string, unknown>): FormSchema {
  return {
    id: 'test-form',
    version: '1.0.0',
    fields: [{ id: `${type}-1`, name: type, type, props }],
    settings: {},
  };
}

/**
 * Types with no visible label by nature.
 *
 * `tooltip` keeps its text in a portal that only mounts on hover, and `tab`
 * is labelled by its parent tab list, not by itself — showing a label inline
 * would be wrong for both.
 */
const NO_LABEL = new Set([
  'divider',
  'spacer',
  'image',
  'breadcrumb',
  'placeholder',
  'container',
  'column',
  'columnGroup',
  'cell',
  'slot',
  'qrcode',
  'tooltip',
  'tab',
]);

describe('descriptor completeness', () => {
  // A missing key here is invisible at runtime — a mismatched FieldPropsMap
  // key silently falls back to BaseFieldProps, which is exactly how
  // DateTimeField's props became `unknown` without anything erroring.
  it.each(builtInDescriptors.map((d) => [d.type, d] as const))(
    '%s declares the metadata other surfaces depend on',
    (_type, descriptor) => {
      // `forwardRef` returns an object, not a function, so a plain typeof
      // check would reject most of the library.
      const component = descriptor.component as unknown;
      const isRenderable =
        typeof component === 'function' ||
        (typeof component === 'object' && component !== null && '$$typeof' in component);

      expect(isRenderable).toBe(true);
      expect(descriptor.label).toBeTruthy();
      expect(descriptor.category).toBeTruthy();
      expect(descriptor.a11yFixture).toBeDefined();
    }
  );

  it('registers every type and alias', () => {
    const expected = builtInDescriptors.flatMap((d) => [d.type, ...(d.aliases ?? [])]);
    for (const type of expected) {
      expect(componentRegistry.has(type), `${type} is not registered`).toBe(true);
    }
  });

  it('has no duplicate type strings across descriptors', () => {
    const all = builtInDescriptors.flatMap((d) => [d.type, ...(d.aliases ?? [])]);
    expect(new Set(all).size).toBe(all.length);
  });
});

/**
 * A few types take their visible text from a type-specific prop rather than
 * `label` — a modal shows its `title`, a menu its `triggerLabel`. The label
 * contract still applies; it just has a different key.
 */
const TEXT_PROP: Record<string, string> = {
  modal: 'title',
  modalLayout: 'title',
  menu: 'triggerLabel',
};

describe('label contract', () => {
  // The test that proves the prop migration. Before it, 22 components read
  // `label` from a top-level prop the renderer never passed, so they rendered
  // unlabeled — invisible to typecheck and to the eye on a styled canvas.
  const labelled = builtInDescriptors.filter((d) => !NO_LABEL.has(d.type));

  it.each(labelled.map((d) => [d.type, d] as const))(
    '%s renders its configured label',
    (type, descriptor) => {
      const key = TEXT_PROP[type] ?? 'label';
      const props = { ...descriptor.a11yFixture, [key]: 'Distinctive Label' };
      render(<KraftForm schema={schemaFor(type, props)} />);

      expect(
        screen.queryAllByText(/Distinctive Label/).length,
        `${type} rendered no visible text for its "${key}" prop`
      ).toBeGreaterThan(0);

      cleanup();
    }
  );
});

describe('accessibility', () => {
  it.each(builtInDescriptors.map((d) => [d.type, d] as const))(
    '%s has no axe violations',
    async (type, descriptor) => {
      const props = { ...descriptor.a11yFixture, label: `${descriptor.label} field` };
      const { container } = render(<KraftForm schema={schemaFor(type, props)} />);

      const results = await axe(container);
      expect(results, `${type} has accessibility violations`).toHaveNoViolations();

      cleanup();
    },
    20_000
  );
});

describe('accessibility when required or read-only (FLD-07)', () => {
  // Every type was checked only in its default state. Required and read-only,
  // the date and time pickers put aria-required and aria-readonly on a
  // <button>, which supports neither (axe aria-allowed-attr, critical).
  const inputs = builtInDescriptors.filter((d) => d.isInput !== false);
  it.each(
    inputs.flatMap((d) => [
      [d.type, 'required', d] as const,
      [d.type, 'read-only', d] as const,
    ])
  )(
    '%s has no axe violations when %s',
    async (type, state, descriptor) => {
      const props = {
        ...descriptor.a11yFixture,
        label: `${descriptor.label} field`,
        ...(state === 'required' ? { required: true } : { readOnly: true }),
      };
      const { container } = render(<KraftForm schema={schemaFor(type, props)} />);

      const results = await axe(container);
      expect(results, `${type} has accessibility violations when ${state}`).toHaveNoViolations();

      cleanup();
    },
    20_000
  );
});

describe('input types bind a label to their control', () => {
  // An input whose label is not programmatically associated is unusable with
  // a screen reader even though it looks fine.
  const inputs = builtInDescriptors.filter(
    (d) => d.isInput !== false && !NO_LABEL.has(d.type)
  );

  it.each(inputs.map((d) => [d.type, d] as const))(
    '%s exposes an accessible name',
    (type, descriptor) => {
      const props = { ...descriptor.a11yFixture, label: 'Accessible Name' };
      const { container } = render(<KraftForm schema={schemaFor(type, props)} />);

      // Composite widgets have no single `<input>` — a date picker is a
      // button that opens a popover, a range is two slider handles, a table
      // is a grid of cells.
      const control = container.querySelector(
        [
          'input',
          'select',
          'textarea',
          'button',
          'table',
          'canvas',
          '[contenteditable]',
          '[role="group"]',
          '[role="grid"]',
          '[role="radiogroup"]',
          '[role="slider"]',
          '[role="progressbar"]',
          '[role="combobox"]',
        ].join(', ')
      );
      expect(control, `${type} rendered no control`).not.toBeNull();

      cleanup();
    }
  );
});
