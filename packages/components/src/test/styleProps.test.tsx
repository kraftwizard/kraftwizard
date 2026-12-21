import { describe, it, expect, beforeAll } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { KraftForm, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * The designer's Style tab used to write props that nothing read.
 *
 * A user set a text colour, a divider style or a bold flag, saw no change, and
 * reasonably concluded the builder was broken. These assert the props reach
 * the DOM — the check that would have caught it.
 */

beforeAll(() => registerAllComponents());

function renderSchema(fields: FormSchema['fields']) {
  cleanup();
  return render(
    <KraftForm schema={{ id: 'style-test', version: '1.0.0', fields, settings: {} }} />
  );
}

describe('per-field colour overrides', () => {
  it('applies props.color as the --kwf-text token so label and control follow', () => {
    const { container } = renderSchema([
      { id: 'a', name: 'a', type: 'text', props: { label: 'Coloured', color: '#dc2626' } },
    ]);

    // Set as the theme token rather than a plain `color`, which `.kwf-input`'s
    // own `text-kwf-text` would override.
    const wrapper = container.querySelector<HTMLElement>('[style*="--kwf-text"]');
    expect(wrapper).not.toBeNull();
    expect(wrapper!.style.getPropertyValue('--kwf-text')).toBe('#dc2626');
    expect(wrapper!.contains(screen.getByLabelText('Coloured'))).toBe(true);
  });

  it('applies props.backgroundColor as the --kwf-background token', () => {
    const { container } = renderSchema([
      { id: 'a', name: 'a', type: 'text', props: { label: 'A', backgroundColor: '#fef2f2' } },
    ]);

    const wrapper = container.querySelector<HTMLElement>('[style*="--kwf-background"]');
    expect(wrapper!.style.getPropertyValue('--kwf-background')).toBe('#fef2f2');
  });

  it('adds no wrapper element when no colour is set', () => {
    const { container } = renderSchema([
      { id: 'a', name: 'a', type: 'text', props: { label: 'A' } },
    ]);

    expect(container.querySelector('[style*="--kwf-text"]')).toBeNull();
    expect(container.querySelector('[style*="--kwf-background"]')).toBeNull();
  });

  it('styles a field nested inside a container', () => {
    // The override lives in FieldRenderer rather than the row wrapper for
    // exactly this case.
    const { container } = renderSchema([
      {
        id: 'box',
        type: 'container',
        children: [
          { id: 'a', name: 'a', type: 'text', props: { label: 'Nested', color: '#059669' } },
        ],
      },
    ]);

    const wrapper = container.querySelector<HTMLElement>('[style*="--kwf-text"]');
    expect(wrapper!.style.getPropertyValue('--kwf-text')).toBe('#059669');
    expect(wrapper!.contains(screen.getByLabelText('Nested'))).toBe(true);
  });
});

describe('divider settings', () => {
  it('honours style, thickness and colour', () => {
    const { container } = renderSchema([
      { id: 'd', type: 'divider', props: { style: 'dashed', thickness: 3, color: '#2563eb' } },
    ]);

    const hr = container.querySelector<HTMLElement>('hr.kwf-divider')!;
    expect(hr.style.borderStyle).toBe('dashed');
    expect(hr.style.borderTopWidth).toBe('3px');
    expect(hr.style.borderColor).toBe('rgb(37, 99, 235)');
  });

  it('defaults to a 1px solid line on the border token', () => {
    const { container } = renderSchema([{ id: 'd', type: 'divider' }]);

    const hr = container.querySelector<HTMLElement>('hr.kwf-divider')!;
    expect(hr.style.borderStyle).toBe('solid');
    expect(hr.style.borderTopWidth).toBe('1px');
  });

  it('draws a vertical rule on the inline edge', () => {
    const { container } = renderSchema([
      { id: 'd', type: 'divider', props: { orientation: 'vertical', thickness: 2 } },
    ]);

    const rule = container.querySelector<HTMLElement>('.kwf-divider-vertical')!;
    expect(rule.style.borderLeftWidth).toBe('2px');
    expect(rule.style.borderTopWidth).toBe('0px');
  });
});

describe('static text', () => {
  it('applies the bold flag', () => {
    const { container } = renderSchema([
      { id: 's', type: 'staticText', props: { content: 'Notice', bold: true } },
    ]);

    expect(container.querySelector('.kwf-static-text')!.className).toContain('font-semibold');
  });

  it('renders HTML content as plain text when no sanitizer is configured', () => {
    // Secure by default: `html: true` without a sanitizer renders text, not
    // markup. It shows the text the author wrote rather than the raw tags,
    // which read as a broken form ("<p>Terms apply</p>").
    const { container } = renderSchema([
      {
        id: 's',
        type: 'staticText',
        props: { content: '<p>Terms <b>apply</b></p><img src=x onerror=alert(1)>', html: true },
      },
    ]);

    expect(container.querySelector('img, b, p:not(.kwf-static-text)')).toBeNull();
    expect(container.querySelector('.kwf-static-text')!.textContent).toBe('Terms apply');
  });
});

describe('progress colour', () => {
  it('maps a named colour onto a theme token', () => {
    const { container } = renderSchema([
      { id: 'p', name: 'p', type: 'progress', props: { label: 'P', color: 'green' } },
    ]);

    const bar = container.querySelector<HTMLElement>('[role="progressbar"] > div')!;
    expect(bar.style.backgroundColor).toContain('--kwf-success');
  });

  it('passes an arbitrary CSS colour through unchanged', () => {
    const { container } = renderSchema([
      { id: 'p', name: 'p', type: 'progress', props: { label: 'P', color: '#123456' } },
    ]);

    const bar = container.querySelector<HTMLElement>('[role="progressbar"] > div')!;
    expect(bar.style.backgroundColor).toBe('rgb(18, 52, 86)');
  });
});
