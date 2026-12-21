// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInDescriptors } from '@kraftwizard/forms-components';
import useBuilderStore from '../store';
import { FormBuilder } from '../FormBuilder';

/**
 * Every palette entry has to survive being dropped on the canvas.
 *
 * The canvas renders through the real renderer in design mode rather than a
 * hand-written preview, so a type that is registered but broken shows up here
 * as an "Unknown field type" placeholder or a thrown error. Driving all 64
 * through the browser is impractical — a canvas that full bogs the page down —
 * but it is cheap and deterministic here.
 */

beforeAll(() => registerAllComponents());

beforeEach(() => {
  useBuilderStore.setState({
    schema: { id: 'test', version: '1.0.0', settings: {}, fields: [] },
    selectedFieldId: null,
  });
});

afterEach(cleanup);

const fieldFor = (type: string, index: number): FieldDefinition => {
  const descriptor = builtInDescriptors.find((d) => d.type === type);
  return {
    id: `${type}-${index}`,
    name: type,
    type,
    // The fixture supplies whatever a type needs to render meaningfully
    // (options for a select, columns for a matrix).
    props: { ...descriptor?.defaultProps, ...descriptor?.a11yFixture, label: `${type} field` },
  };
};

describe('the canvas renders every registered type', () => {
  it.each(builtInDescriptors.map((d) => [d.type] as const))('%s places without error', (type) => {
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields: [fieldFor(type, 0)] },
      selectedFieldId: null,
    });

    const { container } = render(<FormBuilder store={useBuilderStore} />);
    const text = container.textContent ?? '';

    expect(text, `${type} rendered as an unknown type on the canvas`).not.toMatch(
      /Unknown field type/
    );
    expect(container.querySelector('[data-field-id]'), `${type} drew no field card`).not.toBeNull();
  });

  it('renders all 64 types together without collapsing', () => {
    const fields = builtInDescriptors.map((d, i) => fieldFor(d.type, i));
    useBuilderStore.setState({
      schema: { id: 'test', version: '1.0.0', settings: {}, fields },
      selectedFieldId: null,
    });

    const { container } = render(<FormBuilder store={useBuilderStore} />);

    expect(container.textContent ?? '').not.toMatch(/Unknown field type/);
    expect(container.querySelectorAll('[data-field-id]').length).toBe(fields.length);
  });
});

describe('selecting a field on the canvas opens its properties', () => {
  it.each(builtInDescriptors.map((d) => [d.type] as const))(
    '%s can be selected and configured',
    (type) => {
      const field = fieldFor(type, 0);
      useBuilderStore.setState({
        schema: { id: 'test', version: '1.0.0', settings: {}, fields: [field] },
        selectedFieldId: field.id,
      });

      const { container } = render(<FormBuilder store={useBuilderStore} />);
      // Placing a field you then cannot configure is the failure this guards.
      const panel = container.querySelector('.kwf-properties-panel, [class*="kwf-properties"]');
      expect(panel, `${type} opened no properties panel`).not.toBeNull();
      expect(
        container.querySelectorAll('.kwf-properties-input, .kwf-properties-panel input').length,
        `${type} offered no property editors`
      ).toBeGreaterThan(0);
    }
  );
});
