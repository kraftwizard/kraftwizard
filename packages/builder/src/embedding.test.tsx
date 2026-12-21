// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './store';
import { FormBuilder } from './FormBuilder';

/**
 * Embedding the designer in another product (BLD-33): its theme prop was
 * never read and light mode followed any `[data-theme="light"]` ancestor;
 * the KraftWizard mark and a `/docs` link were fixed in the header.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

describe('the designer embedded', () => {
  it('takes its colour scheme from its own prop and attribute', () => {
    const { container } = render(<FormBuilder store={useBuilderStore} theme="light" />);
    expect(container.querySelector('.kwf-builder')).toHaveAttribute('data-kwfb-theme', 'light');
    const css = readFileSync(join(__dirname, 'styles', 'builder.css'), 'utf8');
    expect(css).not.toMatch(/\[data-theme=/);
    expect(css).toContain('[data-kwfb-theme="light"]');
  });

  it('shows the host’s mark and help link, or none', () => {
    const { container, rerender } = render(<FormBuilder store={useBuilderStore} logo={null} />);
    expect(container.querySelector('.kwf-builder-logo')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Documentation' })).toBeNull();
    rerender(<FormBuilder store={useBuilderStore} logo={<span>Acme Forms</span>} helpUrl="https://acme.example/help" />);
    expect(screen.getByText('Acme Forms')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', 'https://acme.example/help');
  });

  it('shows the KraftWizard Forms mark by default', () => {
    // It was a placeholder grid and a lowercase "kraftwizard".
    const { container } = render(<FormBuilder store={useBuilderStore} />);
    const logo = container.querySelector('.kwf-builder-logo')!;
    expect(logo).toHaveTextContent('KraftWizard Forms');
    expect(logo.querySelector('svg.kwf-builder-logo-mark circle.kwf-builder-logo-spark')).not.toBeNull();
  });
});

describe('the designer without its palette', () => {
  it('shows no tabs to switch the palette it hides (F-W3)', () => {
    // Components, Tree, Settings and Forms choose what the palette's place
    // shows; with `hidePalette` they were four buttons that did nothing.
    const { container, rerender } = render(<FormBuilder store={useBuilderStore} hidePalette />);
    expect(container.querySelector('.kwf-builder-nav')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tree' })).toBeNull();
    rerender(<FormBuilder store={useBuilderStore} />);
    expect(screen.getByRole('button', { name: 'Tree' })).toBeInTheDocument();
  });
});
