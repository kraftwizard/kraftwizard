// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { KraftForm } from '../components';
import { componentRegistry, registerFieldType } from '../registry';
import { KraftFormProvider, useKraftFormContext } from '../context';
import { FormRenderer } from './FormRenderer';
import { RenderModeProvider, useSanitizer } from './RenderModeContext';
import { setExpressionEvaluator } from '../engine/computedEngine';
import type { FieldComponentProps, FormSchema } from '../types/schema';
import { registerShippedLocales } from '../locales';

// Core's Spanish and French, at once, as importing @kraftwizard/forms-core/locales does.
registerShippedLocales();

/**
 * Renderer behaviour that belongs to core, not to any component.
 *
 * `@kraftwizard/forms-components` renders every registered type through this renderer,
 * so the components are well covered there. What that suite cannot check is the
 * renderer's own contract: which key a value is stored under, whether a
 * configured action actually runs, whether a condition hides a field, and what
 * happens for a type nobody registered.
 *
 * A deliberately minimal stub component is used so a failure here is never a
 * component's fault.
 */

function Stub({ field, value, onChange, onBlur, error, disabled }: FieldComponentProps) {
  const label = (field.props?.label as string) ?? field.id;
  return (
    <div>
      <label htmlFor={field.id}>{label}</label>
      <input
        id={field.id}
        value={(value as string) ?? ''}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}

beforeEach(() => {
  registerFieldType({ type: 'stub', component: Stub, label: 'Stub', defaultValue: '' });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const schemaOf = (fields: FormSchema['fields']): FormSchema => ({
  id: 'test',
  version: '1.0.0',
  fields,
  settings: {},
});

const typeInto = (label: string, text: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: text } });

describe('value keys', () => {
  it('submits under `name`, not the generated id', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'field-1738169400123', name: 'email', type: 'stub', props: { label: 'Email' } },
        ])}
        handlers={{ onSubmit }}
      />
    );

    typeInto('Email', 'ada@example.com');
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'ada@example.com' });
  });

  it('falls back to the id when a field has no name', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([{ id: 'nameless', type: 'stub', props: { label: 'Nameless' } }])}
        handlers={{ onSubmit }}
      />
    );

    typeInto('Nameless', 'x');
    fireEvent.submit(screen.getByLabelText('Nameless').closest('form')!);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toEqual({ nameless: 'x' });
  });
});

describe('conditions', () => {
  const conditional = schemaOf([
    { id: 'a', name: 'plan', type: 'stub', props: { label: 'Plan' } },
    {
      id: 'b',
      name: 'seats',
      type: 'stub',
      props: { label: 'Seats' },
      conditions: [
        {
          when: { field: 'plan', operator: 'equals', value: 'team' },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
  ]);

  it('hides a field whose condition is unmet', () => {
    render(<KraftForm schema={conditional} />);
    expect(screen.queryByLabelText('Seats')).toBeNull();
  });

  it('reveals it when the referenced field matches', async () => {
    render(<KraftForm schema={conditional} />);
    typeInto('Plan', 'team');
    await waitFor(() => expect(screen.getByLabelText('Seats')).toBeTruthy());
  });

  it('ignores a rule that names no field', () => {
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'a',
            name: 'a',
            type: 'stub',
            props: { label: 'Still here' },
            conditions: [{ when: { field: '', operator: 'notEquals', value: 'x' }, then: { action: 'hide' } }],
          },
        ])}
      />
    );
    // `values[''] !== 'x'` is true, so this used to hide the field on creation.
    expect(screen.getByLabelText('Still here')).toBeTruthy();
  });

  it('applies a disable action', () => {
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'locked', type: 'stub', props: { label: 'Locked' },
            conditions: [{ when: { field: 'locked', operator: 'isEmpty' }, then: { action: 'disable' } }] },
        ])}
      />
    );
    expect((screen.getByLabelText('Locked') as HTMLInputElement).disabled).toBe(true);
  });
});

describe('designer-authored "show when" rules (CORE-04)', () => {
  // The designer writes `then: show` and no `else`; that used to hide nothing.
  const teamSize = schemaOf([
    { id: 'a', name: 'plan', type: 'stub', props: { label: 'Plan' } },
    {
      id: 'b',
      name: 'teamSize',
      type: 'stub',
      props: { label: 'Team size', required: true },
      conditions: [{ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' } }],
    },
    { id: 'c', name: 'note', type: 'stub', props: { label: 'Note' } },
  ]);

  it('hides the field until the rule holds, and does not validate it meanwhile', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={teamSize} initialValues={{ plan: 'solo' }} handlers={{ onSubmit }} />);

    expect(screen.queryByLabelText('Team size')).toBeNull();
    fireEvent.submit(screen.getByLabelText('Plan').closest('form')!);
    // Not validated, and — being hidden — not submitted either.
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ plan: 'solo', note: '' }));

    typeInto('Plan', 'team');
    await waitFor(() => expect(screen.getByLabelText('Team size')).toBeTruthy());
  });

  it('keeps every field on the design canvas, whatever its conditions say', () => {
    // Nested as the builder's canvas nests it.
    render(
      <KraftFormProvider schema={teamSize}>
        <RenderModeProvider mode="design">
          <FormRenderer asForm={false} />
        </RenderModeProvider>
      </KraftFormProvider>
    );
    // An author must be able to see and select the field to edit its rule.
    expect(screen.getByLabelText('Team size')).toBeTruthy();
  });
});

describe('a rule acting on another field (CORE-15)', () => {
  // `then.target` is documented as "Target field ID (defaults to current
  // field)", but nothing read it: a rule on `country` that hides `state`
  // hid `country` itself.
  const countryAndState = (rule: object) =>
    schemaOf([
      { id: 'c', name: 'country', type: 'stub', props: { label: 'Country' }, conditions: [rule as never] },
      { id: 's', name: 'state', type: 'stub', props: { label: 'State' }, validation: [{ type: 'required' }] },
    ]);

  it('hides the target, not the field the rule is written on', () => {
    render(
      <KraftForm
        schema={countryAndState({
          when: { field: 'country', operator: 'notEquals', value: 'US' },
          then: { action: 'hide', target: 'state' },
        })}
      />
    );
    typeInto('Country', 'UK');
    expect(screen.queryByLabelText('State')).toBeNull();
    expect(screen.getByLabelText('Country')).toBeTruthy();

    typeInto('Country', 'US');
    expect(screen.getByLabelText('State')).toBeTruthy();
  });

  it('applies to validation as well: a required target it hides does not block submit', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={countryAndState({
          when: { field: 'country', operator: 'equals', value: 'UK' },
          then: { action: 'hide', target: 's' },
        })}
        handlers={{ onSubmit }}
      />
    );
    typeInto('Country', 'UK');
    fireEvent.submit(screen.getByLabelText('Country').closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ country: 'UK' }));
  });

  it('acts on the field it is written on when `else` names no target', () => {
    render(
      <KraftForm
        schema={countryAndState({
          when: { field: 'country', operator: 'equals', value: 'UK' },
          then: { action: 'disable', target: 'state' },
          else: { action: 'disable' },
        })}
      />
    );
    typeInto('Country', 'UK');
    expect(screen.getByLabelText('State')).toHaveProperty('disabled', true);
    expect(screen.getByLabelText('Country')).toHaveProperty('disabled', false);
    typeInto('Country', 'US');
    expect(screen.getByLabelText('State')).toHaveProperty('disabled', false);
    expect(screen.getByLabelText('Country')).toHaveProperty('disabled', true);
  });

  it('does nothing when its target names no field', () => {
    render(
      <KraftForm
        schema={countryAndState({
          when: { field: 'country', operator: 'equals', value: 'UK' },
          then: { action: 'hide', target: 'nowhere' },
        })}
      />
    );
    typeInto('Country', 'UK');
    expect(screen.getByLabelText('Country')).toBeTruthy();
    expect(screen.getByLabelText('State')).toBeTruthy();
  });
});

describe('submitting (CORE-08, CORE-18)', () => {
  const schema = schemaOf([{ id: 'a', name: 'email', type: 'stub', props: { label: 'Email' } }]);

  it('calls onSubmit once when the form is submitted twice in a row (probe P5)', async () => {
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);
    const form = screen.getByLabelText('Email').closest('form')!;

    // Enter pressed twice before the first request returns.
    fireEvent.submit(form);
    fireEvent.submit(form);

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('reports a failing onSubmit through onError only, not as an unhandled rejection (probe R3)', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const onError = vi.fn();
      render(
        <KraftForm
          schema={schema}
          handlers={{ onSubmit: () => Promise.reject(new Error('500 from API')), onError }}
        />
      );
      fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

      await waitFor(() => expect(onError).toHaveBeenCalledWith({ _form: '500 from API' }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unhandled).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledTimes(1);
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});

describe('actions', () => {
  it('runs a configured onChange action', async () => {
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'a',
            name: 'source',
            type: 'stub',
            props: { label: 'Source' },
            actions: { onChange: [{ type: 'copyToField', params: { targetField: 'backup' } }] },
          },
          { id: 'b', name: 'backup', type: 'stub', props: { label: 'Backup' } },
        ])}
      />
    );

    typeInto('Source', 'Ada');

    await waitFor(() =>
      expect((screen.getByLabelText('Backup') as HTMLInputElement).value).toBe('Ada')
    );
  });

  it('runs a per-form custom action and does not leak it globally', async () => {
    const handler = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'a',
            name: 'a',
            type: 'stub',
            props: { label: 'A' },
            actions: { onBlur: [{ type: 'scopedOnly' }] },
          },
        ])}
        actions={{ scopedOnly: handler }}
      />
    );

    fireEvent.blur(screen.getByLabelText('A'));

    await waitFor(() => expect(handler).toHaveBeenCalledOnce());
    expect(handler.mock.calls[0][0].fieldId).toBe('a');
  });

  it('does nothing for a field with no actions', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <KraftForm schema={schemaOf([{ id: 'a', name: 'a', type: 'stub', props: { label: 'A' } }])} />
    );
    typeInto('A', 'x');
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('style overrides', () => {
  it('emits colours as theme tokens on a wrapper', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'A', color: '#dc2626' } },
        ])}
      />
    );

    const wrapper = container.querySelector<HTMLElement>('[style*="--kwf-text"]');
    expect(wrapper?.style.getPropertyValue('--kwf-text')).toBe('#dc2626');
  });

  it('adds no wrapper when no colour is set', () => {
    const { container } = render(
      <KraftForm schema={schemaOf([{ id: 'a', name: 'a', type: 'stub', props: { label: 'A' } }])} />
    );
    expect(container.querySelector('[style*="--kwf-text"]')).toBeNull();
  });
});

describe('computed fields', () => {
  // `FieldDefinition.computed` was in the schema type and handled by codegen,
  // but the renderer never evaluated it — a field with an expression just
  // stayed empty. Core deliberately ships no expression parser, so these use
  // the function form; the string form goes through the injected evaluator.
  afterEach(() => setExpressionEvaluator(null));

  it('fills a computed field from other values', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'q', name: 'qty', type: 'stub', props: { label: 'Qty' } },
          { id: 'p', name: 'price', type: 'stub', props: { label: 'Price' } },
          {
            id: 't',
            name: 'total',
            type: 'stub',
            props: { label: 'Total' },
            computed: {
              expression: ({ values }) => Number(values.qty ?? 0) * Number(values.price ?? 0),
              dependencies: ['qty', 'price'],
            },
          },
        ])}
        handlers={{ onSubmit }}
      />
    );

    typeInto('Qty', '3');
    typeInto('Price', '7');

    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Total').value).toBe('21'));

    fireEvent.submit(screen.getByLabelText('Qty').closest('form')!);
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ total: 21 }))
    );
  });

  it('recomputes when a dependency changes', async () => {
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'A' } },
          {
            id: 'd',
            name: 'doubled',
            type: 'stub',
            props: { label: 'Doubled' },
            computed: {
              expression: ({ values }) => Number(values.a ?? 0) * 2,
              dependencies: ['a'],
            },
          },
        ])}
      />
    );

    typeInto('A', '5');
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Doubled').value).toBe('10'));
    typeInto('A', '8');
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Doubled').value).toBe('16'));
  });

  it('settles a chain where one computed field feeds another', async () => {
    // The invoice case: total depends on tax, which depends on subtotal.
    render(
      <KraftForm
        schema={schemaOf([
          { id: 's', name: 'sub', type: 'stub', props: { label: 'Sub' } },
          {
            id: 'x',
            name: 'tax',
            type: 'stub',
            props: { label: 'Tax' },
            computed: {
              expression: ({ values }) => Number(values.sub ?? 0) * 0.2,
              dependencies: ['sub'],
            },
          },
          {
            id: 'g',
            name: 'grand',
            type: 'stub',
            props: { label: 'Grand' },
            computed: {
              expression: ({ values }) => Number(values.sub ?? 0) + Number(values.tax ?? 0),
              dependencies: ['sub', 'tax'],
            },
          },
        ])}
      />
    );

    typeInto('Sub', '100');
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Tax').value).toBe('20'));
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Grand').value).toBe('120'));
  });

  it('evaluates a string expression through the installed evaluator', async () => {
    // Stand-in for `@kraftwizard/expressions`, which core does not depend on.
    setExpressionEvaluator((expression, context) => {
      const values = (context as { values: Record<string, unknown> }).values;
      return expression === 'a + b' ? Number(values.a ?? 0) + Number(values.b ?? 0) : undefined;
    });

    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'A' } },
          { id: 'b', name: 'b', type: 'stub', props: { label: 'B' } },
          {
            id: 'c',
            name: 'c',
            type: 'stub',
            props: { label: 'C' },
            computed: { expression: 'a + b', dependencies: ['a', 'b'] },
          },
        ])}
      />
    );

    typeInto('A', '4');
    typeInto('B', '6');
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('C').value).toBe('10'));
  });

  it('leaves the field alone when no evaluator is installed', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'c',
            name: 'c',
            type: 'stub',
            defaultValue: 'untouched',
            props: { label: 'C' },
            computed: { expression: 'a + b', dependencies: ['a'] },
          },
        ])}
      />
    );

    // Blanking the field would be worse than not computing it.
    expect(screen.getByLabelText<HTMLInputElement>('C').value).toBe('untouched');
    await waitFor(() => expect(warn).toHaveBeenCalled());
  });
});

describe('derived values settle in the store (CORE-11, CORE-14, CORE-26)', () => {
  afterEach(() => setExpressionEvaluator(null));

  it('survives computed fields that depend on each other (probe R8)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    // a = b + 1 and b = a + 1 ping-ponged until React threw "Maximum update
    // depth exceeded", taking the form and the host page down.
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'a',
            name: 'a',
            type: 'stub',
            props: { label: 'A' },
            computed: { expression: ({ values }) => Number(values.b ?? 0) + 1, dependencies: ['b'] },
          },
          {
            id: 'b',
            name: 'b',
            type: 'stub',
            props: { label: 'B' },
            computed: { expression: ({ values }) => Number(values.a ?? 0) + 1, dependencies: ['a'] },
          },
        ])}
      />
    );

    expect(screen.getByLabelText('A')).toBeTruthy();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/cycle/i));
  });

  it('survives setValue rules that undo each other', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const flip = (target: string, from: string, to: string) => ({
      when: { field: target, operator: 'equals' as const, value: from },
      then: { action: 'setValue' as const, value: to },
    });
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'x', name: 'x', type: 'stub', props: { label: 'X' }, conditions: [flip('y', 'a', 'b'), flip('y', 'b', 'a')] },
          { id: 'y', name: 'y', type: 'stub', props: { label: 'Y' }, conditions: [flip('x', 'a', 'a'), flip('x', 'b', 'b')] },
        ])}
        initialValues={{ x: 'a', y: 'a' }}
      />
    );
    expect(screen.getByLabelText('X')).toBeTruthy();
  });

  it('settles a computed list instead of recomputing it forever (probe C2)', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'n', name: 'fullName', type: 'stub', props: { label: 'Full name' } },
          {
            id: 'p',
            name: 'parts',
            type: 'stub',
            props: { label: 'Parts' },
            // A fresh array on every evaluation, like split().
            computed: { expression: ({ values }) => String(values.fullName ?? '').split(' '), dependencies: ['fullName'] },
          },
        ])}
        handlers={{ onSubmit }}
      />
    );
    typeInto('Full name', 'Ada Lovelace');
    fireEvent.submit(screen.getByLabelText('Full name').closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ fullName: 'Ada Lovelace', parts: ['Ada', 'Lovelace'] }));
  });

  it('computes on mount without marking the form dirty or calling onChange (CORE-26)', () => {
    const onChange = vi.fn();
    let captured: { isDirty: boolean; values: Record<string, unknown> } | undefined;
    function Probe() {
      const { store } = useKraftFormContext();
      captured = store.getState();
      return null;
    }
    render(
      <KraftFormProvider
        schema={schemaOf([
          { id: 'q', name: 'qty', type: 'stub', props: { label: 'Qty' }, defaultValue: 2 },
          {
            id: 't',
            name: 'total',
            type: 'stub',
            props: { label: 'Total' },
            computed: { expression: ({ values }) => Number(values.qty) * 10, dependencies: ['qty'] },
          },
        ])}
        handlers={{ onChange }}
      >
        <FormRenderer />
        <Probe />
      </KraftFormProvider>
    );
    expect(screen.getByLabelText<HTMLInputElement>('Total').value).toBe('20');
    expect(onChange).not.toHaveBeenCalled();
    expect(captured?.isDirty).toBe(false);
  });
});

describe('a field that throws (ARCH-03)', () => {
  // Nothing caught render errors: one field that threw on bad schema data
  // (`options: "abc"`, a QR value too long) unmounted the whole form, and the
  // host page with it, losing everything the user had typed (probe R2).
  function Boom({ field }: FieldComponentProps): never {
    throw new Error(`cannot render ${field.id}`);
  }

  beforeEach(() => {
    registerFieldType({ type: 'boom', component: Boom as never, label: 'Boom', defaultValue: '' });
  });

  it('shows the rest of the form, keeps what was typed, and reports the field', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRenderError = vi.fn();
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'name', type: 'stub', props: { label: 'Name' } },
          { id: 'b', name: 'broken', type: 'boom', props: { label: 'Broken' } },
        ])}
        handlers={{ onRenderError, onSubmit }}
      />
    );

    expect(screen.getByLabelText('Name')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/could not be shown/i);
    expect(onRenderError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ id: 'b' }));

    typeInto('Name', 'Ada');
    fireEvent.submit(screen.getByLabelText('Name').closest('form')!);
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ada' })));
  });

  it('shows the field again once its definition changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = schemaOf([{ id: 'b', name: 'b', type: 'boom', props: { label: 'B' } }]);
    const { rerender } = render(<KraftForm schema={broken} />);
    expect(screen.getByRole('alert')).toBeTruthy();

    // The designer fixing the property that made it throw.
    rerender(
      <KraftForm schema={{ ...broken, version: '2', fields: [{ id: 'b', name: 'b', type: 'stub', props: { label: 'B' } }] }} />
    );
    expect(screen.getByLabelText('B')).toBeTruthy();
  });

  it('contains a failure of the whole form to its own root', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRenderError = vi.fn();
    render(
      <div>
        <p>Host page</p>
        <KraftForm schema={{ id: 'x', version: '1' } as unknown as FormSchema} handlers={{ onRenderError }} />
      </div>
    );
    expect(screen.getByText('Host page')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/could not be shown/i);
    expect(onRenderError).toHaveBeenCalled();
  });
});

describe('row layout inside containers', () => {
  // `columnSpan` used to be honoured only at the top level: a container's
  // children were mapped straight to fields with no row grouping, so a 7/5
  // pair inside a Panel stacked full-width while the designer showed the
  // property as set. Containers now share the top level's layout unless the
  // descriptor opts out with `ownsChildLayout`.
  const pair = [
    { id: 'a', name: 'a', type: 'stub', props: { label: 'A', columnSpan: 7 } },
    { id: 'b', name: 'b', type: 'stub', props: { label: 'B', columnSpan: 5 } },
  ];

  function PassThrough({ children }: FieldComponentProps) {
    return <div data-testid="box">{children}</div>;
  }

  beforeEach(() => {
    registerFieldType({
      type: 'box',
      component: PassThrough,
      label: 'Box',
      isInput: false,
      isContainer: true,
    });
    registerFieldType({
      type: 'ownBox',
      component: PassThrough,
      label: 'Own Box',
      isInput: false,
      isContainer: true,
      ownsChildLayout: true,
    });
  });

  it('groups a container’s children into a row', () => {
    const { container } = render(
      <KraftForm schema={schemaOf([{ id: 'p', type: 'box', children: pair }])} />
    );

    const row = container.querySelector('[data-testid="box"] .kwf-form-row');
    expect(row).toBeTruthy();
    expect(row!.children).toHaveLength(2);
  });

  it('applies the child’s columnSpan inside the container', () => {
    const { container } = render(
      <KraftForm schema={schemaOf([{ id: 'p', type: 'box', children: pair }])} />
    );

    const cells = container.querySelectorAll<HTMLElement>(
      '[data-testid="box"] .kwf-form-row > div'
    );
    expect(cells[0].style.gridColumn).toBe('span var(--kwf-cell-span, 7)');
    expect(cells[1].style.gridColumn).toBe('span var(--kwf-cell-span, 5)');
  });

  it('leaves children alone when the container owns its layout', () => {
    const { container } = render(
      <KraftForm schema={schemaOf([{ id: 'p', type: 'ownBox', children: pair }])} />
    );

    // Wizard and Tabs pick their active child out of `children` by position,
    // and Container/ColumnGroup place each child in their own flex/grid — a
    // row wrapper would break all of them.
    expect(container.querySelector('[data-testid="box"] .kwf-form-row')).toBeNull();
    expect(screen.getByLabelText('A')).toBeTruthy();
    expect(screen.getByLabelText('B')).toBeTruthy();
  });

  it('still routes values by name for a field inside a row', () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'p', type: 'box', children: pair },
          { id: 's', type: 'stub', props: { label: 'Go' } },
        ])}
        handlers={{ onSubmit }}
      />
    );

    // Grouping reorders fields, so the index path handed to each child has to
    // be resolved from the original list rather than from row position.
    typeInto('A', 'first');
    typeInto('B', 'second');
    fireEvent.submit(screen.getByLabelText('A').closest('form')!);

    return waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ a: 'first', b: 'second' })
      )
    );
  });
});

describe('unknown types', () => {
  it('renders a visible message instead of crashing the form', () => {
    render(
      <KraftForm schema={schemaOf([{ id: 'a', name: 'a', type: 'notRegistered' }])} />
    );
    expect(screen.getByText(/Unknown field type: notRegistered/)).toBeTruthy();
  });

  it('points at the subpath for a type that ships behind an optional peer', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<KraftForm schema={schemaOf([{ id: 'a', name: 'a', type: 'googleMap' }])} />);

    // "Unknown field type" alone reads as "the library is broken"; the real
    // cause is one missing import.
    expect(screen.getByText(/@kraftwizard\/forms-components\/google-map/)).toBeTruthy();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('google-map'));
  });
});

describe('errors', () => {
  it('shows a required error after a submit attempt, not only after blur', async () => {
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'a',
            name: 'a',
            type: 'stub',
            props: { label: 'A' },
            validation: [{ type: 'required', message: 'A is required' }],
          },
        ])}
      />
    );

    fireEvent.submit(screen.getByLabelText('A').closest('form')!);

    // Gating on `touched` alone meant submitting a blank form was blocked with
    // no error visible anywhere.
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('A is required'));
  });

  it('does not submit when validation fails', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'A' },
            validation: [{ type: 'required', message: 'Required' }] },
        ])}
        handlers={{ onSubmit }}
      />
    );

    fireEvent.submit(screen.getByLabelText('A').closest('form')!);
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('registry integration', () => {
  it('merges defaultProps under field.props', () => {
    registerFieldType({
      type: 'withDefaults',
      component: Stub,
      label: 'Defaults',
      defaultProps: { label: 'From descriptor' },
      defaultValue: '',
    });

    render(<KraftForm schema={schemaOf([{ id: 'a', name: 'a', type: 'withDefaults' }])} />);
    expect(screen.getByLabelText('From descriptor')).toBeTruthy();

    cleanup();

    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'withDefaults', props: { label: 'From schema' } },
        ])}
      />
    );
    expect(screen.getByLabelText('From schema')).toBeTruthy();
  });

  it('resolves a type registered under an alias', () => {
    expect(componentRegistry.get('stub')).toBeTruthy();
  });
});

describe('locale', () => {
  function ShowLocale() {
    return <output>{useKraftFormContext().locale}</output>;
  }
  beforeEach(() => {
    registerFieldType({ type: 'showLocale', component: ShowLocale, label: 'Locale', isInput: false });
  });

  it('reads the schema’s own `settings.locale`', () => {
    // The builder's language picker writes `settings.locale`; the renderer
    // used to ignore it and always fell back to English.
    const schema = { ...schemaOf([{ id: 'l', type: 'showLocale' }]), settings: { locale: 'fr' } };
    render(<KraftForm schema={schema} />);
    expect(document.querySelector('output')!.textContent).toBe('fr');
  });

  it('lets the `locale` prop override the schema', () => {
    const schema = { ...schemaOf([{ id: 'l', type: 'showLocale' }]), settings: { locale: 'fr' } };
    render(<KraftForm schema={schema} locale="de" />);
    expect(document.querySelector('output')!.textContent).toBe('de');
  });

  it('lays an Arabic or Hebrew form out right to left, with no locale registered for it (CORE-17)', () => {
    const { container, rerender } = render(<KraftForm schema={schemaOf([{ id: 'l', type: 'showLocale' }])} locale="ar-EG" />);
    expect(container.querySelector('.kwf-root')!.getAttribute('dir')).toBe('rtl');
    rerender(<KraftForm schema={schemaOf([{ id: 'l', type: 'showLocale' }])} locale="he" />);
    expect(container.querySelector('.kwf-root')!.getAttribute('dir')).toBe('rtl');
  });

  it('says the errors already shown in the language switched to (CORE-17)', async () => {
    // Messages were translated when a field was checked and kept as text,
    // so switching language left them in the old one until each was checked
    // again.
    const schema = schemaOf([{ id: 'n', name: 'name', type: 'stub', props: { label: 'Name' }, validation: [{ type: 'required' }] }]);
    const { rerender } = render(<KraftForm schema={schema} locale="en" />);
    fireEvent.submit(screen.getByLabelText('Name').closest('form')!);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('This field is required'));
    rerender(<KraftForm schema={schema} locale="es" />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Este campo es obligatorio'));
  });

  it('keeps an error a rule did not make when the language switches', async () => {
    let setError: ((key: string, message: string) => void) | undefined;
    function GrabStore() {
      setError = useKraftFormContext().store.getState().setError;
      return null;
    }
    registerFieldType({ type: 'grab', component: GrabStore, label: 'Grab', isInput: false });
    const schema = schemaOf([
      { id: 'e', name: 'email', type: 'stub', props: { label: 'Email' } },
      { id: 'g', type: 'grab' },
    ]);
    const { rerender } = render(<KraftForm schema={schema} locale="en" />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'ada@example.com' } });
    fireEvent.blur(screen.getByLabelText('Email'));
    act(() => setError!('email', 'That address is already registered'));
    rerender(<KraftForm schema={schema} locale="es" />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.getByRole('alert').textContent).toBe('That address is already registered');
  });
});

describe('sanitizer', () => {
  function Probe() {
    const sanitize = useSanitizer();
    return <output>{sanitize ? sanitize('<b>x</b>') : 'none'}</output>;
  }
  beforeEach(() => {
    registerFieldType({ type: 'probe', component: Probe, label: 'Probe', isInput: false });
  });
  const probeSchema = () => schemaOf([{ id: 'p', type: 'probe' }]);

  it('inherits an enclosing provider’s sanitizer', () => {
    // The builder installs one around its canvas and preview; each nested
    // KraftWizard replaced it with `undefined`, so HTML never rendered there.
    render(
      <RenderModeProvider mode="runtime" sanitize={() => 'outer'}>
        <KraftForm schema={probeSchema()} />
      </RenderModeProvider>
    );
    expect(document.querySelector('output')!.textContent).toBe('outer');
  });

  it('prefers its own `sanitize` prop', () => {
    render(
      <RenderModeProvider mode="runtime" sanitize={() => 'outer'}>
        <KraftForm schema={probeSchema()} sanitize={() => 'inner'} />
      </RenderModeProvider>
    );
    expect(document.querySelector('output')!.textContent).toBe('inner');
  });
});

describe('inline-label controls in a row', () => {
  beforeEach(() => {
    registerFieldType({
      type: 'toggle-stub',
      component: Stub,
      label: 'Toggle',
      defaultValue: false,
      labelPlacement: 'inline',
    });
  });

  it('drops a switch beside a labelled input to the input’s line', () => {
    // A switch carries its label inline, so at the top of a shared row it sat
    // level with its neighbour's label rather than beside the input.
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'Name', columnSpan: 8 } },
          { id: 'b', name: 'b', type: 'toggle-stub', props: { label: 'Active', columnSpan: 4 } },
        ])}
      />
    );
    const aligned = container.querySelectorAll('.kwf-form-cell--align-control');
    expect(aligned).toHaveLength(1);
    expect(aligned[0].contains(screen.getByLabelText('Active'))).toBe(true);
  });

  it('leaves a row of inline-label controls alone', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'toggle-stub', props: { label: 'One', columnSpan: 6 } },
          { id: 'b', name: 'b', type: 'toggle-stub', props: { label: 'Two', columnSpan: 6 } },
        ])}
      />
    );
    expect(container.querySelector('.kwf-form-cell--align-control')).toBeNull();
  });
});

describe('custom theme colours', () => {
  it('carries a custom primary to filled surfaces', () => {
    // The filled-button colour is resolved where the theme declares it, so a
    // primary set in the theme editor used to miss the Submit button.
    const { container } = render(
      <KraftForm schema={schemaOf([])} theme={{ primary: '#e11d48' }} />
    );
    const root = container.querySelector<HTMLElement>('.kwf-root')!;
    expect(root.style.getPropertyValue('--kwf-primary-solid')).toBe('#e11d48');
  });

  it('keeps an explicit filled colour', () => {
    const { container } = render(
      <KraftForm schema={schemaOf([])} theme={{ primary: '#fda4af', 'primary-solid': '#9f1239' }} />
    );
    const root = container.querySelector<HTMLElement>('.kwf-root')!;
    expect(root.style.getPropertyValue('--kwf-primary-solid')).toBe('#9f1239');
  });
});

describe('reset', () => {
  it('a reset button restores the store, not just the DOM', async () => {
    registerFieldType({
      type: 'resetBtn',
      component: () => <button type="reset">Reset</button>,
      label: 'Reset',
      isInput: false,
    });
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', name: 'a', type: 'stub', props: { label: 'Name' } },
          { id: 'r', type: 'resetBtn' },
        ])}
        initialValues={{ a: 'initial' }}
      />
    );
    typeInto('Name', 'changed');
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('changed');
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('initial'));
  });
});

describe('<KraftForm onSubmit> (CORE-19)', () => {
  // It was the renderer's native handler: it received the DOM event and
  // replaced validation, so a required field left empty "submitted" an
  // event object.
  const required = schemaOf([
    { id: 'e', name: 'email', type: 'stub', props: { label: 'Email' }, validation: [{ type: 'required', message: 'Needed' }] },
  ]);
  const submit = () => fireEvent.submit(screen.getByLabelText('Email').closest('form')!);

  it('is not called while the form is invalid', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={required} onSubmit={onSubmit} />);
    submit();
    expect((await screen.findByRole('alert')).textContent).toBe('Needed');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('receives the values of a valid form', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={required} onSubmit={onSubmit} />);
    typeInto('Email', 'ada@example.com');
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ email: 'ada@example.com' }));
  });

  it('wins over handlers.onSubmit, with a warning', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const top = vi.fn();
    const nested = vi.fn();
    render(<KraftForm schema={required} onSubmit={top} handlers={{ onSubmit: nested }} />);
    typeInto('Email', 'ada@example.com');
    submit();
    await waitFor(() => expect(top).toHaveBeenCalled());
    expect(nested).not.toHaveBeenCalled();
    expect(warn.mock.calls.flat().join(' ')).toMatch(/onSubmit/);
    vi.unstubAllEnvs();
  });
});

describe('a field’s action list (CORE-31)', () => {
  it('runs in order, each action finishing before the next', async () => {
    const order: string[] = [];
    const actions = {
      save: async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        order.push('save');
      },
      leave: () => void order.push('leave'),
    };
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'n', name: 'note', type: 'stub', props: { label: 'Note' }, actions: { onChange: [{ type: 'save' }, { type: 'leave' }] } },
        ])}
        actions={actions}
      />
    );
    typeInto('Note', 'x');
    await waitFor(() => expect(order).toEqual(['save', 'leave']));
  });

  it('runs every debounced action, not only the last', async () => {
    const ran: string[] = [];
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'q',
            name: 'query',
            type: 'stub',
            props: { label: 'Query' },
            actions: { onChange: [{ type: 'suggest', debounce: 10 }, { type: 'track', debounce: 10 }] },
          },
        ])}
        actions={{ suggest: () => void ran.push('suggest'), track: () => void ran.push('track') }}
      />
    );
    typeInto('Query', 'a');
    typeInto('Query', 'ab');
    await waitFor(() => expect(ran.sort()).toEqual(['suggest', 'track']));
  });
});

describe('the actions prop (CORE-32)', () => {
  const schema = schemaOf([
    { id: 'n', name: 'note', type: 'stub', props: { label: 'Note' }, actions: { onChange: [{ type: 'save' }] } },
  ]);

  it('runs the handler from the latest render', async () => {
    const saved: string[] = [];
    const { rerender } = render(<KraftForm schema={schema} actions={{ save: () => void saved.push('ada') }} />);
    rerender(<KraftForm schema={schema} actions={{ save: () => void saved.push('grace') }} />);
    typeInto('Note', 'x');
    await waitFor(() => expect(saved).toEqual(['grace']));
  });

  it('forgets a handler no longer passed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const saved: string[] = [];
    const { rerender } = render(<KraftForm schema={schema} actions={{ save: () => void saved.push('old') }} />);
    rerender(<KraftForm schema={schema} actions={{}} />);
    typeInto('Note', 'x');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(saved).toEqual([]);
  });
});

describe('rows around a hidden field (CORE-34)', () => {
  // Rows were formed before visibility was known, so a hidden field left an
  // empty row, margin and all, or an empty cell in a grid row.
  const hiddenUnless = (value: string) => [
    { when: { field: 'mode', operator: 'equals' as const, value }, then: { action: 'show' as const } },
  ];

  it('leaves no empty row', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'm', name: 'mode', type: 'stub', props: { label: 'Mode' } },
          { id: 'v', name: 'vat', type: 'stub', props: { label: 'VAT' }, conditions: hiddenUnless('business') },
          { id: 'n', name: 'notes', type: 'stub', props: { label: 'Notes' } },
        ])}
      />
    );
    const rows = [...container.querySelectorAll('.kwf-form-row-auto')];
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.textContent)).toBe(true);
    typeInto('Mode', 'business');
    expect(container.querySelectorAll('.kwf-form-row-auto')).toHaveLength(3);
  });

  it('leaves no empty cell in a row', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'm', name: 'mode', type: 'stub', props: { label: 'Mode' } },
          { id: 'v', name: 'vat', type: 'stub', props: { label: 'VAT', row: 1, columnSpan: 6 }, conditions: hiddenUnless('business') },
          { id: 'c', name: 'city', type: 'stub', props: { label: 'City', row: 1, columnSpan: 6 } },
        ])}
      />
    );
    const row = container.querySelector('.kwf-form-row')!;
    expect(row.children).toHaveLength(1);
    expect(row.textContent).toContain('City');
  });
});

describe('focusField and scrollToField (CORE-36)', () => {
  it('find a field by its name, as other actions do', async () => {
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'f1',
            name: 'country',
            type: 'stub',
            props: { label: 'Country' },
            actions: { onChange: [{ type: 'focusField', params: { targetField: 'vat' } }] },
          },
          { id: 'f2', name: 'vat', type: 'stub', props: { label: 'VAT' } },
        ])}
      />
    );
    typeInto('Country', 'DE');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('VAT')));
  });
});

describe('clearField (CORE-38)', () => {
  it('empties a field as its type does', async () => {
    registerFieldType({
      type: 'stubList',
      component: ({ field, value }: FieldComponentProps) => <output aria-label={field.props?.label as string}>{JSON.stringify(value)}</output>,
      label: 'List',
      defaultValue: () => [],
    });
    render(
      <KraftForm
        schema={schemaOf([
          { id: 'r', name: 'reset', type: 'stub', props: { label: 'Reset' }, actions: { onChange: [{ type: 'clearField', params: { targetField: 'tags' } }] } },
          { id: 't', name: 'tags', type: 'stubList', props: { label: 'Tags' }, defaultValue: ['a'] },
        ])}
      />
    );
    expect(screen.getByLabelText('Tags').textContent).toBe('["a"]');
    typeInto('Reset', 'x');
    // `''` broke a list field.
    await waitFor(() => expect(screen.getByLabelText('Tags').textContent).toBe('[]'));
  });
});

describe('onFocus and onClick actions (FLD-35)', () => {
  // The designer offers them and the schema declares them; nothing ran them.
  it('run when focus enters the field and on a click in it', async () => {
    const ran: string[] = [];
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'e',
            name: 'email',
            type: 'stub',
            props: { label: 'Email' },
            actions: { onFocus: [{ type: 'hint' }], onClick: [{ type: 'track' }] },
          },
        ])}
        actions={{ hint: () => void ran.push('focus'), track: () => void ran.push('click') }}
      />
    );
    const input = screen.getByLabelText('Email');
    fireEvent.focus(input);
    fireEvent.click(input);
    await waitFor(() => expect(ran).toEqual(['focus', 'click']));
  });
});

describe('a field type registered late (LAY-09)', () => {
  it('is used by a form already on screen, rules and all', async () => {
    // The store compiled each field when the form first rendered; a type
    // registered after that counted as an unknown input with no rules.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([{ id: 'e', name: 'email', type: 'lateEmail', props: { label: 'Email' } }])}
        handlers={{ onSubmit }}
      />
    );
    act(() => {
      registerFieldType({ type: 'lateEmail', component: Stub, label: 'Email', defaultValue: '', impliedRules: () => [{ type: 'email', message: 'Not an email' }] });
    });
    typeInto('Email', 'nope');
    fireEvent.submit(screen.getByLabelText('Email').closest('form')!);
    expect((await screen.findByRole('alert')).textContent).toBe('Not an email');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is reported in development while it is missing', () => {
    vi.stubEnv('NODE_ENV', 'development');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<KraftForm schema={schemaOf([{ id: 'x', name: 'x', type: 'neverRegistered' }])} />);
    expect(warn.mock.calls.flat().join(' ')).toContain('neverRegistered');
    vi.unstubAllEnvs();
  });
});
