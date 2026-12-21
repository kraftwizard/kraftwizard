// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';
import { PropertiesPanel } from './components/PropertiesPanel';

/**
 * The designer's own accessibility (BLD-32): inspector tabs with tab
 * semantics, closed drawers out of the Tab order, a visible focus ring and a
 * readable danger button.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const withField = () =>
  useBuilderStore.setState({
    schema: { id: 'a', version: '1', settings: {}, fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }] },
    selectedFieldId: 'n',
  });

describe('the inspector’s tabs', () => {
  it('are a tablist, moved through with the arrow keys', () => {
    withField();
    render(<PropertiesPanel />);
    const tabs = screen.getAllByRole('tab');
    expect(screen.getByRole('tablist', { name: 'Field settings' })).toBeInTheDocument();
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false', 'false']);
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Style' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Style');
  });
});

describe('closed drawers', () => {
  it('are out of the Tab order', () => {
    // Narrow: both panels are drawers, closed to begin with.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600 } as DOMRect);
    withField();
    const { container } = render(<FormBuilder store={useBuilderStore} />);
    expect(container.querySelector('.kwf-builder-palette')).toHaveAttribute('inert');
    expect(container.querySelector('.kwf-builder-properties')).toHaveAttribute('inert');
  });

  it('start closed instead of sliding out of view when the layout changes', async () => {
    // Narrow from the first paint: the panels were drawn docked, then slid off
    // as drawers, half-clipped meanwhile.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 800, height: 600 } as DOMRect);
    withField();
    const { container } = render(<FormBuilder store={useBuilderStore} />);
    const main = container.querySelector('.kwf-builder-main')!;
    expect(main).toHaveClass('kwf-builder-main--left-drawer', 'kwf-builder-main--settling');
    // A frame later, opening and closing them slides again.
    await act(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    expect(main).not.toHaveClass('kwf-builder-main--settling');
  });
});

describe('the designer’s stylesheet', () => {
  const css = readFileSync(join(__dirname, 'styles', 'builder.css'), 'utf8');

  it('draws focus as a solid ring in the accent', () => {
    expect(css).toMatch(/--kwfb-focus-ring:\s*0 0 0 2px var\(--kwfb-accent\);/);
  });

  it('fills danger buttons with a red white text can be read on', () => {
    expect(css).toMatch(/\.kwf-dialog-btn--danger \{[^}]*background: var\(--kwfb-error-solid/);
  });
});

describe('the designer before it has measured itself', () => {
  it('lays its panels out by the viewport in the server’s HTML, and by its own width once mounted (F-W3)', async () => {
    // Rendered on the server the layout is always the wide one: at a phone's
    // width both panels were painted docked until hydration snapped them away.
    const { renderToString } = await import('react-dom/server');
    const html = renderToString(<FormBuilder store={useBuilderStore} />);
    expect(html).toMatch(/class="kwf-builder kwf-builder--wide kwf-builder--unmeasured/);
    const css = readFileSync(join(__dirname, 'styles', 'builder.css'), 'utf8');
    expect(css).toMatch(/@media \(max-width: 899px\) \{\s*\.kwf-builder--unmeasured \.kwf-builder-main > \.kwf-builder-properties \{\s*display: none;/);
    expect(css).toMatch(/@media \(max-width: 1179px\) \{\s*\.kwf-builder--unmeasured \.kwf-builder-main > :is\(\.kwf-builder-palette, \.kwf-builder-tree\) \{\s*display: none;/);

    const { container } = render(<FormBuilder store={useBuilderStore} />);
    expect(container.querySelector('.kwf-builder')).not.toHaveClass('kwf-builder--unmeasured');
  });
});
