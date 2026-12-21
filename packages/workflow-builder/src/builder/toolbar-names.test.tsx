/**
 * The toolbar's buttons keep their names on a narrow editor, where their
 * labels are hidden to make room: hidden with `display: none`, a label left
 * the name, and the button fell back to its title — "Test run ⌘Enter" on a
 * phone, where there's no keyboard to press it with.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import { leadRouting } from '../test/fixtures';

afterEach(cleanup);

describe('the toolbar on a narrow editor', () => {
  it('names each button by its label, as at full width', () => {
    const style = document.createElement('style');
    style.textContent = readFileSync(resolve(import.meta.dirname, '../styles/builder.css'), 'utf8');
    document.head.append(style);
    try {
      const { container } = render(<WorkflowBuilder definition={leadRouting()} />);
      container.querySelector('.kwwb')!.setAttribute('data-size', 'sm');
      const bar = within(screen.getByRole('toolbar', { name: 'Workflow toolbar' }));
      for (const name of ['Test run', 'Properties']) expect(bar.getByRole('button', { name })).toBeTruthy();
    } finally {
      style.remove();
    }
  });
});
