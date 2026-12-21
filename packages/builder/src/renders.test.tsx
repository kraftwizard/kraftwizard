// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { Profiler, type ReactNode } from 'react';
import { DndContext } from '@dnd-kit/core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { BuilderStoreProvider, createBuilderStore } from './store';
import { Toolbar } from './components/Toolbar';
import { Palette } from './components/Palette';

/**
 * A keystroke in a property re-renders what shows that property, not the
 * whole designer (BLD-31). The toolbar and every palette item subscribed to
 * the entire store.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

function renders(ui: ReactNode) {
  const store = createBuilderStore({ autosave: false });
  store.getState().loadSchema({
    id: 'r',
    version: '1',
    fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }],
  });
  let count = 0;
  render(
    <BuilderStoreProvider value={store}>
      <DndContext>
        <Profiler id="part" onRender={() => (count += 1)}>
          {ui}
        </Profiler>
      </DndContext>
    </BuilderStoreProvider>
  );
  return { store, count: () => count };
}

describe.each([
  ['the toolbar', <Toolbar key="t" />],
  ['the palette', <Palette key="p" />],
])('%s', (_, ui) => {
  it('does not re-render while a label is typed', () => {
    const { store, count } = renders(ui);
    // The first edit enables Undo, which the toolbar shows.
    act(() => store.getState().updateFieldProps('n', { label: 'First' }));
    const before = count();
    for (const label of ['N', 'Na', 'Nam', 'Name!']) {
      act(() => store.getState().updateFieldProps('n', { label }));
    }
    expect(count() - before).toBe(0);
  });
});
