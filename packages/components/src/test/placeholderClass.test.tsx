import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * `.kwf-placeholder` was two things: the date-time and range pickers marked
 * their placeholder text with it, and the skeleton component draws a grey
 * rounded block with it. So "Select date and time…" sat on a grey block.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

describe('picker placeholder text', () => {
  it.each(['datetime', 'dateRange'])('%s uses its own class, not the skeleton block’s', (type) => {
    const { container } = render(
      <KraftForm schema={{ id: 'f', version: '1', fields: [{ id: 'x', name: 'x', type, props: { label: 'When' } }] }} />
    );
    const shown = container.querySelector<HTMLElement>('[id$="-value"]')!;
    expect(shown.classList.contains('kwf-value-placeholder')).toBe(true);
    expect(shown.classList.contains('kwf-placeholder')).toBe(false);
  });
});
