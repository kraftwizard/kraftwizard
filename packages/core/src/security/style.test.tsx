// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { KraftForm } from '../components/KraftForm';
import { componentRegistry } from '../registry/componentRegistry';
import type { FieldComponentProps, FormSchema } from '../types';
import { safeSchemaClassName, safeSchemaStyle } from './style';

/**
 * Schema `style` and `className` were applied verbatim, so a schema could
 * cover the host page or load a tracker (LAY-16).
 */

afterEach(cleanup);

describe('safeSchemaStyle', () => {
  it('keeps layout, spacing, colour and type', () => {
    const style = { maxWidth: '20rem', marginTop: 8, color: 'red', fontWeight: 600, gridColumn: 'span 2', '--kwf-primary': '#123' };
    expect(safeSchemaStyle(style)).toEqual(style);
  });

  it('drops positioning, resource loads and negative margins', () => {
    expect(
      safeSchemaStyle({
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        transform: 'scale(50)',
        boxShadow: '0 0 0 100vmax black',
        backgroundImage: 'url(https://tracker.example/p.gif)',
        backgroundColor: 'url(https://tracker.example/p.gif)',
        marginTop: '-2000px',
        width: '10px; position: fixed',
      })
    ).toBeUndefined();
  });
});

describe('safeSchemaClassName', () => {
  it('keeps ordinary classes and drops positioning ones', () => {
    expect(safeSchemaClassName('card md:w-1/2 fixed inset-0 z-50 md:absolute !sticky -top-4 [position:fixed] kwf-modal-overlay')).toBe(
      'card md:w-1/2'
    );
  });
});

describe('a field rendered from a schema', () => {
  componentRegistry.register({
    type: 'styleProbe',
    label: 'Style probe',
    component: ({ field }: FieldComponentProps) => <div data-testid="probe" className={field.className} style={field.style} />,
  });
  const schema: FormSchema = {
    id: 'f',
    version: '1',
    fields: [{ id: 'p', type: 'styleProbe', className: 'card fixed inset-0', style: { position: 'fixed', inset: 0, color: 'red' } }],
  };

  it('reaches its component without positioning', () => {
    const { getByTestId } = render(<KraftForm schema={schema} />);
    const probe = getByTestId('probe');
    expect(probe.className).toBe('card');
    expect(probe.style.position).toBe('');
    expect(probe.style.color).toBe('red');
  });

  it('keeps everything when the host trusts its schemas', () => {
    const { getByTestId } = render(<KraftForm schema={schema} trustSchemaStyles />);
    expect(getByTestId('probe').style.position).toBe('fixed');
  });
});

describe('a theme from the schema (BLD-28)', () => {
  it('keeps its base theme and drops unsafe tokens', () => {
    const { container } = render(
      <KraftForm
        schema={{
          id: 't',
          version: '1',
          settings: { theme: { base: 'dark', primary: '#7c3aed', surface: 'url(https://tracker.example/p)', 'a}b': 'red' } },
          fields: [],
        }}
      />
    );
    const root = container.querySelector<HTMLElement>('.kwf-root')!;
    expect(root.dataset.kwfTheme).toBe('dark');
    expect(root.style.getPropertyValue('--kwf-primary')).toBe('#7c3aed');
    expect(root.style.getPropertyValue('--kwf-surface')).toBe('');
    expect(root.style.getPropertyValue('--kwf-base')).toBe('');
  });
});
