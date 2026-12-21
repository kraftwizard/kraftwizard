import { afterEach, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { WorkflowBuilder } from './WorkflowBuilder';
import type { WorkflowBuilderHandle } from './types';
import { RunList } from '../runs/RunList';
import { AuditLog } from '../ops';
import { Icon } from '../ui/Icon';
import { rowStep } from '../ui/dir';
import { leadRouting } from '../test/fixtures';

/** The lead-routing workflow behind a webhook, whose settings have help and plain options. */
const hooked = () => {
  const d = leadRouting();
  d.nodes[0] = { id: 'form', type: 'trigger.webhook', name: 'Lead arrives', settings: {}, x: 0, y: 0 };
  return d;
};
import { loaded } from '../test/lazy';
import fr from '../locales/fr';
import { help as frHelp } from '../i18n/help/fr';

afterEach(cleanup);

const root = (c: HTMLElement) => c.firstElementChild as HTMLElement;

describe('right to left (EMB-24)', () => {
  it('lays out Arabic and Hebrew right to left and says which language the UI is in', () => {
    for (const locale of ['ar', 'he'] as const) {
      const { container, unmount } = render(<WorkflowBuilder definition={leadRouting()} locale={locale} />);
      expect(root(container).getAttribute('dir')).toBe('rtl');
      expect(root(container).getAttribute('lang')).toBe(locale);
      unmount();
    }
    const { container } = render(<WorkflowBuilder definition={leadRouting()} />);
    // Left to right is set, not inherited: an English editor on a right-to-left page stays readable.
    expect(root(container).getAttribute('dir')).toBe('ltr');
    expect(root(container).getAttribute('lang')).toBe('en');
  });

  it('takes the direction from the host when it says so', () => {
    const { container } = render(<WorkflowBuilder definition={leadRouting()} dir="rtl" />);
    expect(root(container).getAttribute('dir')).toBe('rtl');
  });

  it('keeps the drawing’s geometry, mirroring only the text in steps and the canvas controls', () => {
    const { container } = render(<WorkflowBuilder definition={leadRouting()} locale="ar" />);
    expect(container.querySelector('.react-flow')?.getAttribute('dir')).toBe('ltr');
    for (const node of container.querySelectorAll('.kwwb-node')) expect(node.getAttribute('dir')).toBe('rtl');
    expect(container.querySelector('.react-flow__attribution')?.className).toContain('left');
  });

  it('opens menus from the button’s left edge', () => {
    const { container } = render(<WorkflowBuilder definition={leadRouting()} locale="he" />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const menu = container.querySelector<HTMLElement>('.kwwb-menu')!;
    expect(menu.style.right).toBe('auto');
    expect(menu.style.left).toBe('0px');
  });

  it('mirrors icons that point along the text, and arrow keys along a row', () => {
    const { container } = render(
      <div dir="rtl">
        <Icon name="undo" />
        <Icon name="check" />
        <button type="button">x</button>
      </div>
    );
    const [undo, check] = container.querySelectorAll('svg');
    expect(undo.classList.contains('kw-i-dir')).toBe(true);
    expect(check.classList.contains('kw-i-dir')).toBe(false);
    const btn = container.querySelector('button')!;
    expect(rowStep({ key: 'ArrowLeft', currentTarget: btn })).toBe(1);
    expect(rowStep({ key: 'ArrowRight', currentTarget: btn })).toBe(-1);
    expect(rowStep({ key: 'ArrowRight', currentTarget: document.body })).toBe(1);
    expect(rowStep({ key: 'ArrowDown', currentTarget: btn }, true)).toBe(1);
  });

  it('turns the run list and ops screens right to left too', () => {
    const list = render(<RunList locale="ar" load={async () => ({ runs: [], next: null })} />);
    expect(root(list.container).getAttribute('dir')).toBe('rtl');
    list.unmount();
    const audit = render(<AuditLog locale="he" load={async () => ({ items: [], cursor: null })} />);
    expect(root(audit.container).getAttribute('dir')).toBe('rtl');
    expect(root(audit.container).getAttribute('lang')).toBe('he');
  });
});

describe('language packs in the editor (EMB-23)', () => {
  it('shows a pack’s strings, step setting labels, help and options', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={hooked()} locale="fr" messages={fr} />);
    expect(screen.getByRole('button', { name: fr['tb.undo'] })).toBeTruthy();
    act(() => ref.current!.select('check'));
    await loaded();
    // Settings help comes with the settings form, apart from the pack (LIB-09).
    expect(await screen.findByText(frHelp['field.logic.if.conditions.help']!)).toBeTruthy();
    expect(fr['field.logic.if.conditions.help']).toBeUndefined();
    act(() => ref.current!.select('form'));
    await loaded();
    expect(await screen.findByText(frHelp['field.trigger.webhook.respond.help']!)).toBeTruthy();
    // A field whose manifest has no help gets the editor's.
    expect(screen.getByText(frHelp['field.trigger.webhook.path.help']!)).toBeTruthy();
    // The select shows its chosen option's label.
    expect(screen.getByText(fr['field.trigger.webhook.respond.opt.accepted']!)).toBeTruthy();
  });

  it('shows Spanish help and options without a pack: Spanish comes with the editor', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={hooked()} locale="es" />);
    act(() => ref.current!.select('form'));
    await loaded();
    // They arrive just after the editor, the first time it runs in Spanish.
    expect(await screen.findByText('Al instante, con el ID de ejecución')).toBeTruthy();
    expect(screen.getByText(/Con la salida de un paso, la petición espera/)).toBeTruthy();
  });
});
