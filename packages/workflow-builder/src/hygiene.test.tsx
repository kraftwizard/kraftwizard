/**
 * The package's surface (G-37): no internals exported, typed definitions and
 * message keys, a changelog, a README that lists the languages, server
 * rendering without warnings (ssr.test.tsx), hydration without mismatches, and expression
 * errors in the editor's language.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createRef, createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { cleanup, render, screen } from '@testing-library/react';
import * as pkg from './index';
import { WorkflowBuilder, type Messages, type WorkflowBuilderProps } from './index';
import type { WorkflowBuilderHandle } from './builder/types';
import { leadRouting } from './test/fixtures';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const here = import.meta.dirname;

describe('the package surface (G-37)', () => {
  it('exports no internals: the store, the graph helpers or the mutable catalogue', () => {
    for (const name of ['EditorStore', 'graph', 'LOCALES']) expect(Object.keys(pkg)).not.toContain(name);
  });

  it('types a definition and message keys', () => {
    // @ts-expect-error -- a definition is a WorkflowDefinition, not anything
    const bad: WorkflowBuilderProps = { definition: 42 };
    // @ts-expect-error -- a key that isn't in the catalogue is a typo
    const typo: Messages = { 'tb.undoo': 'Back' };
    // Catalogue keys, step and field labels, and every plural form are keys.
    const ok: Messages = { 'tb.undo': 'Back', 'step.acme.invoice': 'Invoice', 'field.acme.invoice.amount': 'Amount', 'lib.hidden.few': '{n} hidden' };
    expect([bad, typo, ok]).toHaveLength(3);
  });

  it('has release notes: a released section in its changelog, or a summary for its pending release', () => {
    const log = readFileSync(resolve(here, '../CHANGELOG.md'), 'utf8');
    expect(log.split('\n')[0]).toBe('# @kraftwizard/workflow-builder');
    // Until it's released, `npm run version` writes its section from the changesets and this summary.
    const released = /^## \d+\.\d+\.\d+/m.test(log) && (log.match(/^- /gm)?.length ?? 0) > 0;
    const summary = resolve(here, '../../../release-summaries/workflow-builder.md');
    const pending = existsSync(summary) && readFileSync(summary, 'utf8').trim().length > 0;
    expect(released || pending).toBe(true);
  });

  it('lists every language in the README', () => {
    const readme = readFileSync(resolve(here, '../README.md'), 'utf8');
    for (const code of ['en', 'es', 'fr', 'de', 'pt-BR', 'ar', 'he']) expect(readme, code).toContain(`\`${code}\``);
  });
});

describe('hydration (G-37)', () => {
  const element = () => createElement(WorkflowBuilder, { definition: leadRouting(), chrome: 'full', onSave: async () => undefined });

  it('hydrates on a Mac without a mismatch from the shortcut labels', async () => {
    const html = renderToString(element());
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.append(container);
    const recoverable = vi.fn();
    const root = await act(async () => hydrateRoot(container, element(), { onRecoverableError: recoverable }));
    expect(recoverable).not.toHaveBeenCalled();
    expect(error.mock.calls.map((c) => String(c[0])).filter((m) => /did not match|hydrat/i.test(m))).toEqual([]);
    // Then the Mac's own labels.
    expect(container.querySelector('[aria-keyshortcuts*="Enter"]')?.getAttribute('aria-keyshortcuts')).toBe('Meta+Enter');
    act(() => root.unmount());
    container.remove();
  });
});

describe('expression errors in the editor’s language (G-37)', () => {
  it('shows a broken template’s problems in Spanish', () => {
    const def = leadRouting();
    def.nodes[2].settings = { ...def.nodes[2].settings, subject: 'Hola {{ form.name', body: '{{ nope(form.name) }}' };
    const ref = createRef<WorkflowBuilderHandle>();
    render(<WorkflowBuilder ref={ref} definition={def} locale="es" />);
    act(() => ref.current!.select('email'));
    expect(screen.getAllByText(/Este \{\{ no se cierra nunca/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/nope\(\) no es una función que puedas usar aquí/).length).toBeGreaterThan(0);
  });
});
