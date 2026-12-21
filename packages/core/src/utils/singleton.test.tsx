// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { FieldComponentProps } from '../types';

/**
 * Two copies of @kraftwizard/forms-core on one page (ARCH-04).
 *
 * The field registry, the validators, the action registry, the expression
 * evaluator and the React contexts were each a module-level singleton. A
 * second copy — core 0.2 at the top of an app beside a components package
 * that brought 0.1, or a CommonJS copy beside the ESM one — had its own of
 * each: `registerAllComponents()` filled one registry while `<KraftForm>` read
 * the other ("Unknown field type" for everything), and a component's
 * `useKraftFormContext()` threw "must be used within a KraftFormProvider".
 * Here the module graph is loaded twice to stand in for the two copies.
 */

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function twoCopies() {
  const first = await import('../index');
  vi.resetModules();
  const second = await import('../index');
  return { first, second };
}

function Stub({ field, value, onChange }: FieldComponentProps) {
  return (
    <label>
      {String(field.props?.label)}
      <input value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

describe('a second copy of core', () => {
  it('is a separate module, yet renders types registered through the first', async () => {
    const { first, second } = await twoCopies();
    expect(second.KraftForm).not.toBe(first.KraftForm);

    first.registerFieldType({ type: 'twoCopiesStub', component: Stub, label: 'Stub' });
    render(
      <second.KraftForm
        schema={{ id: 'f', version: '1', fields: [{ id: 'a', name: 'a', type: 'twoCopiesStub', props: { label: 'Shared' } }] }}
      />
    );
    expect(screen.getByLabelText('Shared')).toBeTruthy();
    expect(screen.queryByText(/Unknown field type/)).toBeNull();
  });

  it('provides the context a component built against the first copy reads', async () => {
    const { first, second } = await twoCopies();
    function ReadsFirst() {
      const { schema } = first.useKraftFormContext();
      return <p>{schema.id}</p>;
    }
    render(
      <second.KraftFormProvider schema={{ id: 'from-second', version: '1', fields: [] }}>
        <ReadsFirst />
      </second.KraftFormProvider>
    );
    expect(screen.getByText('from-second')).toBeTruthy();
  });

  it('shares validators, actions and the expression evaluator', async () => {
    const { first, second } = await twoCopies();
    first.registerValidator('twoCopiesRule', (value) => (value === 'ok' ? undefined : 'not ok'));
    first.registerAction('twoCopiesAction', () => {});
    first.setExpressionEvaluator(() => 42);
    try {
      expect(second.getRegisteredActionNames()).toContain('twoCopiesAction');
      expect(second.hasExpressionEvaluator()).toBe(true);

      const store = second.createFormStore({
        id: 'f',
        version: '1',
        fields: [{ id: 'a', name: 'a', type: 'twoCopiesStub', validation: [{ type: 'custom', validator: 'twoCopiesRule' }] }],
      });
      expect(await store.getState().validateForm()).toBe(false);
    } finally {
      first.unregisterAction('twoCopiesAction');
      first.setExpressionEvaluator(null);
    }
  });

  it('warns when the two copies are different versions', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const versions = Symbol.for('@kraftwizard/forms-core:versions');
    const slot = (globalThis as unknown as Record<symbol, { versions: Set<string>; warned: boolean }>)[versions];
    slot?.versions.add('0.0.0-other');
    if (slot) slot.warned = false;

    vi.resetModules();
    await import('../index');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('copies of @kraftwizard/forms-core'));
    slot?.versions.delete('0.0.0-other');
  });
});
