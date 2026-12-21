import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createFormStore } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';
import { registerShippedLocales } from '../locales';

// Core's Spanish and French, at once, as importing @kraftwizard/forms-core/locales does.
registerShippedLocales();

/**
 * A registry with just enough descriptors to exercise the store. `component`
 * is never rendered here, so a stub satisfies the type.
 */
function makeRegistry() {
  const registry = new FieldTypeRegistry();
  const stub = (() => null) as never;

  registry.register({
    type: 'text',
    component: stub,
    label: 'Text',
    category: 'field',
    defaultValue: '',
  });
  registry.register({
    type: 'checkbox',
    component: stub,
    label: 'Checkbox',
    category: 'field',
    defaultValue: false,
  });
  registry.register({
    type: 'file',
    component: stub,
    label: 'File',
    category: 'field',
    // Factory form: mutable defaults must not be shared between instances.
    defaultValue: () => [] as unknown[],
  });
  registry.register({
    type: 'matrix',
    component: stub,
    label: 'Matrix',
    category: 'field',
    defaultValue: () => ({}) as Record<string, unknown>,
  });
  registry.register({
    type: 'heading',
    component: stub,
    label: 'Heading',
    category: 'static',
    isInput: false,
  });

  return registry;
}

let registry: FieldTypeRegistry;
beforeEach(() => {
  registry = makeRegistry();
});

describe('value keys', () => {
  it('keys values by `name`, not the generated `id`', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'text-1738169400123', name: 'email', type: 'text' },
        { id: 'text-1738169400456', name: 'fullName', type: 'text' },
      ],
    };

    const store = createFormStore(schema, { registry });
    store.getState().setValue('email', 'ada@example.com');

    expect(Object.keys(store.getState().values).sort()).toEqual(['email', 'fullName']);
    expect(store.getState().values.email).toBe('ada@example.com');
    // The generated id must not leak into the payload.
    expect(store.getState().values).not.toHaveProperty('text-1738169400123');
  });

  it('falls back to `id` when a field has no name', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'legacy-field', type: 'text' }],
    };

    const store = createFormStore(schema, { registry });
    expect(store.getState().values).toHaveProperty('legacy-field');
  });

  it('accepts either the id or the name when setting a value', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'text-1', name: 'email', type: 'text' }],
    };

    const store = createFormStore(schema, { registry });

    // Rules authored against the id must still resolve.
    store.getState().setValue('text-1', 'via-id');
    expect(store.getState().values.email).toBe('via-id');

    store.getState().setValue('email', 'via-name');
    expect(store.getState().values.email).toBe('via-name');
  });

  it('does not treat the children of an `ownsChildValues` container as form fields', async () => {
    // A repeater's children are its item template; their values live inside
    // the repeater's own array. As form fields they were seeded, validated
    // and submitted alongside it — and a required template field blocked
    // every submit, since nothing could ever fill the top-level key.
    registry.register({
      type: 'repeater',
      component: (() => null) as never,
      label: 'Repeater',
      category: 'field',
      isContainer: true,
      ownsChildValues: true,
      defaultValue: () => [] as unknown[],
    });
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        {
          id: 'r',
          name: 'items',
          type: 'repeater',
          children: [{ id: 't', name: 'sku', type: 'text', props: { required: true } }],
        },
      ],
    };

    const store = createFormStore(schema, { registry });

    expect(Object.keys(store.getState().values)).toEqual(['items']);
    expect(await store.getState().validateForm()).toBe(true);
  });
});

describe('initial values', () => {
  it('uses the registry default per type rather than empty string', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'a', name: 'agree', type: 'checkbox' },
        { id: 'b', name: 'docs', type: 'file' },
        { id: 'c', name: 'grid', type: 'matrix' },
      ],
    };

    const { values } = createFormStore(schema, { registry }).getState();

    expect(values.agree).toBe(false);
    expect(values.docs).toEqual([]);
    expect(values.grid).toEqual({});
  });

  it('keeps a declared `null` default rather than coercing it to `\'\'`', () => {
    registry.register({
      type: 'number',
      component: (() => null) as never,
      label: 'Number',
      category: 'field',
      defaultValue: null,
    });
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'a', name: 'qty', type: 'number' },
        { id: 'b', name: 'note', type: 'text' },
      ],
    };

    const { values } = createFormStore(schema, { registry }).getState();

    expect(values.qty).toBeNull();
    expect(values.note).toBe('');
  });

  it('does not share mutable defaults between store instances', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'docs', type: 'file' }],
    };

    const first = createFormStore(schema, { registry }).getState().values.docs as unknown[];
    const second = createFormStore(schema, { registry }).getState().values.docs as unknown[];

    first.push('leaked');
    expect(second).toEqual([]);
  });

  it('omits non-input fields from the payload', () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'h', name: 'sectionTitle', type: 'heading' },
        { id: 't', name: 'email', type: 'text' },
      ],
    };

    const { values } = createFormStore(schema, { registry }).getState();

    expect(Object.keys(values)).toEqual(['email']);
  });
});

describe('validation', () => {
  it('validates `props.required` even with no explicit rule array', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'email', type: 'text', props: { required: true } }],
    };

    const store = createFormStore(schema, { registry });
    const valid = await store.getState().validateForm();

    expect(valid).toBe(false);
    expect(store.getState().errors.email).toBe('This field is required');
  });

  it('does not duplicate an explicitly declared required rule', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        {
          id: 'a',
          name: 'email',
          type: 'text',
          props: { required: true },
          validation: [{ type: 'required', message: 'Custom message' }],
        },
      ],
    };

    const store = createFormStore(schema, { registry });
    await store.getState().validateForm();

    expect(store.getState().errors.email).toBe('Custom message');
  });

  it('never blocks submission on a conditionally hidden field', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'a', name: 'hasPet', type: 'checkbox' },
        {
          id: 'b',
          name: 'petName',
          type: 'text',
          props: { required: true },
          conditions: [
            {
              when: { field: 'hasPet', operator: 'equals', value: true },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
      ],
    };

    const store = createFormStore(schema, { registry });

    // petName is hidden because hasPet is false — it must not block.
    expect(await store.getState().validateForm()).toBe(true);

    store.getState().setValue('hasPet', true);
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors.petName).toBe('This field is required');
  });
});

describe('required', () => {
  /** Validate one required field holding `value`; returns its error. */
  async function requiredError(type: string, value: unknown) {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'x', type, props: { required: true } }],
    };
    const store = createFormStore(schema, { registry, initialValues: { x: value } });
    await store.getState().validateForm();
    return store.getState().errors.x;
  }

  it('treats an unticked checkbox as empty', async () => {
    // "Required" on a checkbox means "must be ticked", as in HTML.
    expect(await requiredError('checkbox', false)).toBe('This field is required');
    expect(await requiredError('checkbox', true)).toBeUndefined();
  });

  it.each([
    ['a list of blank rows', [{}, { a: '', b: null }]],
    ['a blank date range', { start: '', end: '' }],
    ['a list of empty strings', ['', '']],
  ])('treats %s as empty', async (_label, value) => {
    // A repeater seeds `minItems` rows and a table `minRows`, so "empty" is
    // rarely `[]` — it is rows with nothing in them.
    expect(await requiredError('matrix', value)).toBe('This field is required');
  });

  it.each([
    ['a row with one filled cell', [{ a: '', b: 'x' }]],
    ['zero', 0],
    ['a Date', new Date('2026-01-15')],
  ])('accepts %s', async (_label, value) => {
    // A Date has no own keys; it used to read as an empty object.
    expect(await requiredError('matrix', value)).toBeUndefined();
  });
});

describe('submit', () => {
  it('marks every input touched so errors become visible', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        { id: 'h', name: 'title', type: 'heading' },
        { id: 'a', name: 'email', type: 'text', props: { required: true } },
      ],
    };

    const store = createFormStore(schema, { registry });
    expect(store.getState().touched.email).toBe(false);

    await store.getState().submit();

    expect(store.getState().touched.email).toBe(true);
    // Non-inputs are not touched — they have no value or error to reveal.
    expect(store.getState().touched.title).toBeUndefined();
  });

  it('reports validation failures through onError', async () => {
    const onError = vi.fn();
    const onSubmit = vi.fn();
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'email', type: 'text', props: { required: true } }],
    };

    const store = createFormStore(schema, { registry, onError, onSubmit });
    await store.getState().submit();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ email: 'This field is required' });
    expect(store.getState().isSubmitting).toBe(false);
  });

  it('surfaces a rejecting onSubmit through onError and clears isSubmitting', async () => {
    const onError = vi.fn();
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'email', type: 'text' }],
    };

    const store = createFormStore(schema, {
      registry,
      onError,
      onSubmit: () => Promise.reject(new Error('network down')),
    });

    await expect(store.getState().submit()).rejects.toThrow('network down');
    expect(onError).toHaveBeenCalledWith({ _form: 'network down' });
    expect(store.getState().isSubmitting).toBe(false);
  });

  it('submits values keyed by name', async () => {
    const onSubmit = vi.fn();
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'text-1738169400123', name: 'email', type: 'text' }],
    };

    const store = createFormStore(schema, { registry, onSubmit });
    store.getState().setValue('email', 'ada@example.com');
    await store.getState().submit();

    expect(onSubmit).toHaveBeenCalledWith({ email: 'ada@example.com' });
  });
});

describe('onChange', () => {
  it('fires with the updated values', () => {
    const onChange = vi.fn();
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [{ id: 'a', name: 'email', type: 'text' }],
    };

    const store = createFormStore(schema, { registry, onChange });
    store.getState().setValue('email', 'x@y.z');

    expect(onChange).toHaveBeenCalledWith({ email: 'x@y.z' });
  });
});

describe('repeater items', () => {
  // A repeater's template fields are validated once per item, under item
  // paths. Before this they were not validated at all: a required SKU on an
  // invoice line was required in the designer and ignored at submit.
  beforeEach(() => {
    registry.register({
      type: 'repeater',
      component: (() => null) as never,
      label: 'Repeater',
      category: 'field',
      isContainer: true,
      ownsChildValues: true,
      defaultValue: () => [] as unknown[],
    });
  });

  const lines = (extra: Partial<FormSchema['fields'][number]> = {}): FormSchema => ({
    id: 'f',
    version: '1.0',
    fields: [
      {
        id: 'r',
        name: 'lines',
        type: 'repeater',
        children: [
          { id: 't-sku', name: 'sku', type: 'text', props: { required: true } },
          { id: 't-note', name: 'note', type: 'text' },
        ],
        ...extra,
      },
    ],
  });

  const storeWith = (items: unknown[], schema = lines(), options = {}) =>
    createFormStore(schema, { registry, initialValues: { lines: items }, ...options });

  it('validates a template field in every item, under its item path', async () => {
    const store = storeWith([{ sku: 'A-1' }, { sku: '' }, { sku: 'C-3' }]);

    expect(await store.getState().validateForm()).toBe(false);
    const { errors } = store.getState();
    expect(errors['lines.1.sku']).toBe('This field is required');
    expect(errors['lines.0.sku']).toBeUndefined();
    expect(errors['lines.2.sku']).toBeUndefined();
    // Optional template fields raise nothing.
    expect(errors['lines.1.note']).toBeUndefined();
  });

  it('passes once every item is filled', async () => {
    const store = storeWith([{ sku: 'A-1' }, { sku: 'B-2' }]);
    expect(await store.getState().validateForm()).toBe(true);
  });

  it('validates a template given in `props.fields`, the documented prop (CORE-16)', async () => {
    // The repeater renders `props.fields` when it has no children, but the
    // store compiled only `children`: a required SKU written to the
    // documented prop was never checked, and an empty line submitted.
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        {
          id: 'r',
          name: 'lines',
          type: 'repeater',
          props: { fields: [{ id: 't-sku', name: 'sku', type: 'text', props: { required: true } }] },
        },
      ],
    };
    const store = storeWith([{ sku: 'A-1' }, { sku: '' }], schema);

    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors['lines.1.sku']).toBe('This field is required');
    expect(store.getState().errors['lines.0.sku']).toBeUndefined();
  });

  it('validates a single item field by its path', async () => {
    const store = storeWith([{ sku: '' }]);
    expect(await store.getState().validateField('lines.0.sku')).toBe(false);
    expect(store.getState().errors['lines.0.sku']).toBe('This field is required');
  });

  it('skips every item of a hidden repeater', async () => {
    const schema = lines({
      conditions: [
        {
          when: { field: 'lines', operator: 'isEmpty' },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    });
    // Non-empty, so the condition hides it.
    const store = storeWith([{ sku: '' }], schema);
    expect(await store.getState().validateForm()).toBe(true);
  });

  it('evaluates an item field’s conditions against its own item', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1.0',
      fields: [
        {
          id: 'r',
          name: 'lines',
          type: 'repeater',
          children: [
            { id: 't-kind', name: 'kind', type: 'text' },
            {
              id: 't-serial',
              name: 'serial',
              type: 'text',
              props: { required: true },
              conditions: [
                {
                  when: { field: 'kind', operator: 'equals', value: 'hardware' },
                  then: { action: 'show' },
                  else: { action: 'hide' },
                },
              ],
            },
          ],
        },
      ],
    };
    const store = storeWith(
      [
        { kind: 'service', serial: '' },
        { kind: 'hardware', serial: '' },
      ],
      schema
    );

    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors['lines.0.serial']).toBeUndefined();
    expect(store.getState().errors['lines.1.serial']).toBe('This field is required');
  });

  it('marks item fields touched and reports them by path on a failed submit', async () => {
    const onError = vi.fn();
    const onSubmit = vi.fn();
    const store = storeWith([{ sku: 'A-1' }, { sku: '' }], lines(), { onError, onSubmit });

    await store.getState().submit();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ 'lines.1.sku': 'This field is required' });
    expect(store.getState().touched['lines.1.sku']).toBe(true);
  });

  it('moves item errors with their items', async () => {
    const store = storeWith([{ sku: '' }, { sku: 'B-2' }, { sku: '' }]);
    await store.getState().validateForm();
    store.getState().setTouched('lines.2.sku');

    // Remove the middle item: the third becomes the second.
    store.getState().remapItems('lines', [0, 2]);

    const { errors, touched } = store.getState();
    expect(errors['lines.0.sku']).toBe('This field is required');
    expect(errors['lines.1.sku']).toBe('This field is required');
    expect(errors['lines.2.sku']).toBeUndefined();
    expect(touched['lines.1.sku']).toBe(true);
    expect(touched['lines.2.sku']).toBeUndefined();
  });

  it('drops errors for items that no longer exist', async () => {
    const store = storeWith([{ sku: 'A-1' }, { sku: '' }]);
    await store.getState().validateForm();
    expect(store.getState().errors['lines.1.sku']).toBeTruthy();

    // Replaced wholesale (by an action, say) rather than through the UI.
    store.getState().setValue('lines', [{ sku: 'A-1' }]);

    expect(await store.getState().validateForm()).toBe(true);
    expect(store.getState().errors['lines.1.sku']).toBeUndefined();
    expect(store.getState().isValid).toBe(true);
  });
});

describe('fields inside a hidden container', () => {
  // A field is on screen only while every container around it is. Validation
  // used to consult the field's *own* conditions alone — and a field inside a
  // conditional section has none — so a required "Company name" in a
  // "Company details" panel shown only to businesses blocked every personal
  // user's submit, with the error attached to a control that was not rendered.
  const containerTypes = ['panel', 'card', 'tabs', 'tab', 'wizard', 'wizardStep', 'columnGroup', 'column'];

  beforeEach(() => {
    for (const type of containerTypes) {
      registry.register({
        type,
        component: (() => null) as never,
        label: type,
        category: 'structure',
        isInput: false,
        isContainer: true,
      });
    }
    registry.register({
      type: 'repeater',
      component: (() => null) as never,
      label: 'Repeater',
      category: 'field',
      isContainer: true,
      ownsChildValues: true,
      defaultValue: () => [] as unknown[],
    });
  });

  type Field = FormSchema['fields'][number];

  const shownToBusinesses: Field['conditions'] = [
    {
      when: { field: 'isBusiness', operator: 'equals', value: true },
      then: { action: 'show' },
      else: { action: 'hide' },
    },
  ];

  const companyName: Field = {
    id: 'company-name',
    name: 'companyName',
    type: 'text',
    props: { required: true },
  };

  const box = (id: string, type: string, children: Field[], conditions?: Field['conditions']): Field => ({
    id,
    type,
    children,
    ...(conditions ? { conditions } : {}),
  });

  const formWith = (section: Field): FormSchema => ({
    id: 'f',
    version: '1.0',
    fields: [{ id: 'is-business', name: 'isBusiness', type: 'checkbox' }, section],
  });

  it.each<[string, Field]>([
    ['panel', box('details', 'panel', [companyName], shownToBusinesses)],
    ['card', box('details', 'card', [companyName], shownToBusinesses)],
    ['tab', box('tabs', 'tabs', [box('details', 'tab', [companyName], shownToBusinesses)])],
    [
      'wizard step',
      box('wizard', 'wizard', [
        box('step-1', 'wizardStep', [{ id: 'email', name: 'email', type: 'text' }]),
        box('details', 'wizardStep', [companyName], shownToBusinesses),
      ]),
    ],
    ['column', box('columns', 'columnGroup', [box('details', 'column', [companyName], shownToBusinesses)])],
    ['column group', box('columns', 'columnGroup', [box('col', 'column', [companyName])], shownToBusinesses)],
    [
      'container several levels up',
      box('details', 'card', [box('inner', 'panel', [box('cols', 'columnGroup', [box('col', 'column', [companyName])])])], shownToBusinesses),
    ],
    [
      'container between two visible ones',
      box('outer', 'card', [box('details', 'panel', [box('cols', 'columnGroup', [box('col', 'column', [companyName])])], shownToBusinesses)]),
    ],
  ])('does not block submit on a required field inside a hidden %s', async (_label, section) => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const store = createFormStore(formWith(section), { registry, onSubmit, onError });

    await store.getState().submit();

    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('enforces the field again once its section is shown', async () => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const store = createFormStore(formWith(box('details', 'panel', [companyName], shownToBusinesses)), {
      registry,
      onSubmit,
      onError,
    });

    store.getState().setValue('isBusiness', true);
    await store.getState().submit();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ companyName: 'This field is required' });
  });

  it('clears an error raised while the section was shown once it is hidden', async () => {
    const store = createFormStore(formWith(box('details', 'panel', [companyName], shownToBusinesses)), {
      registry,
      initialValues: { isBusiness: true },
    });
    expect(await store.getState().validateForm()).toBe(false);

    store.getState().setValue('isBusiness', false);

    // Validated on its own too, as a wizard step and a blur do.
    expect(await store.getState().validateField('companyName')).toBe(true);
    expect(await store.getState().validateForm()).toBe(true);
    expect(store.getState().errors.companyName).toBeUndefined();
  });

  it('skips every item of a repeater inside a hidden section', async () => {
    const lines: Field = {
      id: 'lines',
      name: 'lines',
      type: 'repeater',
      children: [{ id: 'sku', name: 'sku', type: 'text', props: { required: true } }],
    };
    const store = createFormStore(formWith(box('details', 'panel', [lines], shownToBusinesses)), {
      registry,
      initialValues: { lines: [{ sku: '' }] },
    });

    expect(await store.getState().validateForm()).toBe(true);
  });

  it('skips a repeater item field whose section is hidden for that item', async () => {
    // Inside the template, the section's condition reads the item's own values.
    const lines: Field = {
      id: 'lines',
      name: 'lines',
      type: 'repeater',
      children: [
        { id: 'kind', name: 'kind', type: 'text' },
        box(
          'hardware',
          'panel',
          [{ id: 'serial', name: 'serial', type: 'text', props: { required: true } }],
          [
            {
              when: { field: 'kind', operator: 'equals', value: 'hardware' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ]
        ),
      ],
    };
    const store = createFormStore(
      { id: 'f', version: '1.0', fields: [lines] },
      {
        registry,
        initialValues: {
          lines: [
            { kind: 'service', serial: '' },
            { kind: 'hardware', serial: '' },
          ],
        },
      }
    );

    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors['lines.0.serial']).toBeUndefined();
    expect(store.getState().errors['lines.1.serial']).toBe('This field is required');
  });
});

describe('rules implied by the field type', () => {
  // Email format, number bounds and text limits existed only as HTML
  // attributes; the form renders with `noValidate`, so none ever ran.
  beforeEach(() => {
    registry.register({
      type: 'email',
      component: (() => null) as never,
      label: 'Email',
      category: 'field',
      defaultValue: '',
      impliedRules: () => [{ type: 'email' }],
    });
    registry.register({
      type: 'number',
      component: (() => null) as never,
      label: 'Number',
      category: 'field',
      defaultValue: null,
      impliedRules: (p) => [
        ...(typeof p.min === 'number' ? [{ type: 'min', value: p.min }] : []),
        ...(typeof p.max === 'number' ? [{ type: 'max', value: p.max }] : []),
      ],
    });
  });

  const errorFor = async (field: FormSchema['fields'][number], value: unknown, locale?: string) => {
    const store = createFormStore(
      { id: 'f', version: '1.0', fields: [field] },
      { registry, initialValues: { [field.name!]: value }, locale }
    );
    await store.getState().validateForm();
    return store.getState().errors[field.name!];
  };

  it('checks an email field’s format', async () => {
    expect(await errorFor({ id: 'e', name: 'e', type: 'email' }, 'not-an-email')).toBeTruthy();
    expect(await errorFor({ id: 'e', name: 'e', type: 'email' }, 'a@b.co')).toBeUndefined();
    // Empty is `required`'s business, not the format rule's.
    expect(await errorFor({ id: 'e', name: 'e', type: 'email' }, '')).toBeUndefined();
  });

  it('enforces a number field’s min and max', async () => {
    const field = { id: 'n', name: 'n', type: 'number', props: { min: 1, max: 10 } };
    expect(await errorFor(field, 50)).toBeTruthy();
    expect(await errorFor(field, 0)).toBeTruthy();
    expect(await errorFor(field, 5)).toBeUndefined();
    expect(await errorFor(field, null)).toBeUndefined();
  });

  it('lets a declared rule override the implied one', async () => {
    const field = {
      id: 'e',
      name: 'e',
      type: 'email',
      validation: [{ type: 'email', message: 'Use your work address' }],
    };
    expect(await errorFor(field, 'nope')).toBe('Use your work address');
  });

  it('writes default messages in the form’s language', async () => {
    expect(await errorFor({ id: 'e', name: 'e', type: 'email' }, 'nope', 'fr')).toBe(
      'Saisissez une adresse e-mail valide'
    );
    expect(await errorFor({ id: 't', name: 't', type: 'text', props: { required: true } }, '', 'es')).toBe(
      'Este campo es obligatorio'
    );
  });
});

describe('date and phone rules', () => {
  const run = async (rule: { type: string; value?: unknown }, value: unknown) => {
    const store = createFormStore(
      { id: 'f', version: '1.0', fields: [{ id: 'd', name: 'd', type: 'text', validation: [rule] }] },
      { registry, initialValues: { d: value } }
    );
    await store.getState().validateForm();
    return store.getState().errors.d;
  };

  it('bounds a date', async () => {
    expect(await run({ type: 'minDate', value: '2026-01-10' }, '2026-01-09')).toBeTruthy();
    expect(await run({ type: 'minDate', value: '2026-01-10' }, '2026-01-10')).toBeUndefined();
    expect(await run({ type: 'maxDate', value: '2026-01-10' }, '2026-01-11')).toBeTruthy();
  });

  it('bounds both ends of a date range', async () => {
    expect(await run({ type: 'maxDate', value: '2026-01-10' }, { start: '2026-01-01', end: '2026-01-20' })).toBeTruthy();
  });

  it('checks E.164 phone numbers', async () => {
    expect(await run({ type: 'phone' }, '+919876543210')).toBeUndefined();
    expect(await run({ type: 'phone' }, '98765')).toBeTruthy();
  });

  it('survives an invalid pattern typed in the designer', async () => {
    expect(await run({ type: 'pattern', value: '([' }, 'abc')).toBeUndefined();
  });
});

describe('embedded form sections (CORE-03)', () => {
  // An embedded form's fields used to render into top-level keys the store
  // had never compiled, so a required field inside one was never validated.
  // They now form a record under the embed's own key.
  const withEmbed = () => {
    registry.register({
      type: 'embed',
      component: (() => null) as never,
      label: 'Embed',
      category: 'template',
      isInput: false,
      sectionFields: (field) => (field.props?.formSchema as FormSchema | undefined)?.fields,
    });
    return registry;
  };

  const taxFields = [
    { id: 'tax-id', name: 'taxId', type: 'text', props: { required: true } },
    { id: 'vat', name: 'vat', type: 'checkbox' },
  ];

  const hostWith = (...fields: FormSchema['fields']): FormSchema => ({ id: 'host', version: '1', fields });

  it('seeds an inline section as a record under the embed’s key', () => {
    const store = createFormStore(
      hostWith({ id: 'e', name: 'company', type: 'embed', props: { formSchema: { id: 's', fields: taxFields } } }),
      { registry: withEmbed() }
    );
    expect(store.getState().values).toEqual({ company: { taxId: '', vat: false } });
  });

  it('validates the section’s fields under their section path', async () => {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const store = createFormStore(
      hostWith({ id: 'e', name: 'company', type: 'embed', props: { formSchema: { id: 's', fields: taxFields } } }),
      { registry: withEmbed(), onSubmit, onError }
    );

    await store.getState().submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ 'company.taxId': expect.any(String) });

    store.getState().setValue('company.taxId', 'GB1');
    expect(store.getState().values.company).toEqual({ taxId: 'GB1', vat: false });
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalledWith({ company: { taxId: 'GB1', vat: false } });
  });

  it('takes a section loaded later through registerSection, keeping supplied values', async () => {
    const store = createFormStore(hostWith({ id: 'e', name: 'company', type: 'embed', props: {} }), {
      registry: withEmbed(),
      initialValues: { company: { vat: true, accountId: 7 } },
    });
    expect(store.getState().values).toEqual({ company: { vat: true, accountId: 7 } });
    // Nothing to validate until the section arrives.
    expect(await store.getState().validateForm()).toBe(true);

    store.getState().registerSection('company', taxFields);
    expect(store.getState().values).toEqual({ company: { vat: true, accountId: 7, taxId: '' } });
    expect(store.getState().isDirty).toBe(false);
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors['company.taxId']).toBeTruthy();
  });

  it('drops the errors of fields a re-registered section no longer has', async () => {
    const store = createFormStore(hostWith({ id: 'e', name: 'company', type: 'embed', props: {} }), {
      registry: withEmbed(),
    });
    store.getState().registerSection('company', taxFields);
    await store.getState().validateForm();
    expect(store.getState().isValid).toBe(false);

    store.getState().registerSection('company', [{ id: 'n', name: 'note', type: 'text' }]);
    expect(store.getState().errors['company.taxId']).toBeUndefined();
    expect(store.getState().isValid).toBe(true);
  });

  it('ignores a section that is not a field list', () => {
    const store = createFormStore(
      hostWith({ id: 'e', name: 'company', type: 'embed', props: { formSchema: { id: 'broken' } } }),
      { registry: withEmbed() }
    );
    store.getState().registerSection('company', { data: [] } as never);
    expect(store.getState().values).toEqual({ company: {} });
  });

  it('keeps two copies of one section apart', () => {
    const address = { id: 'a', fields: [{ id: 'street', name: 'street', type: 'text' }] };
    const store = createFormStore(
      hostWith(
        { id: 'b', name: 'billing', type: 'embed', props: { formSchema: address } },
        { id: 's', name: 'shipping', type: 'embed', props: { formSchema: address } }
      ),
      { registry: withEmbed() }
    );
    store.getState().setValue('billing.street', '1 Main St');
    expect(store.getState().values).toEqual({ billing: { street: '1 Main St' }, shipping: { street: '' } });
  });

  it('evaluates section conditions against the section first, then the host form', async () => {
    const fields = [
      { id: 'registered', name: 'registered', type: 'checkbox' },
      {
        id: 'number',
        name: 'number',
        type: 'text',
        props: { required: true },
        conditions: [
          {
            when: { field: 'registered', operator: 'equals' as const, value: true },
            then: { action: 'show' as const },
            else: { action: 'hide' as const },
          },
          {
            when: { field: 'country', operator: 'equals' as const, value: 'US' },
            then: { action: 'hide' as const },
          },
        ],
      },
    ];
    const store = createFormStore(
      hostWith(
        { id: 'country', name: 'country', type: 'text' },
        { id: 'e', name: 'vat', type: 'embed', props: { formSchema: { id: 'v', fields } } }
      ),
      { registry: withEmbed() }
    );

    expect(await store.getState().validateForm()).toBe(true);
    store.getState().setValue('vat.registered', true);
    expect(await store.getState().validateForm()).toBe(false);
    store.getState().setValue('country', 'US');
    expect(await store.getState().validateForm()).toBe(true);
  });

  it('skips a hidden embed’s fields and nests sections inside sections', async () => {
    const inner = { id: 'i', fields: [{ id: 'city', name: 'city', type: 'text', props: { required: true } }] };
    const outer = {
      id: 'o',
      fields: [{ id: 'addr', name: 'address', type: 'embed', props: { formSchema: inner } }],
    };
    const store = createFormStore(
      hostWith(
        { id: 'show', name: 'show', type: 'checkbox' },
        {
          id: 'e',
          name: 'billing',
          type: 'embed',
          props: { formSchema: outer },
          conditions: [
            {
              when: { field: 'show', operator: 'equals', value: true },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        }
      ),
      { registry: withEmbed() }
    );

    expect(store.getState().values).toEqual({ show: false, billing: { address: { city: '' } } });
    expect(await store.getState().validateForm()).toBe(true);
    store.getState().setValue('show', true);
    expect(await store.getState().validateForm()).toBe(false);
    expect(store.getState().errors['billing.address.city']).toBeTruthy();
  });
});

describe('one effective field for the renderer and the store (CORE-05/06/07)', () => {
  // Validation consulted only `visible` and the static `props.required`, so a
  // condition that disabled a field, required it, relaxed it or hid it was
  // honoured on screen and ignored by the validator and the payload.
  const when = (field: string, value: unknown) => ({
    field,
    operator: 'equals' as const,
    value,
  });

  async function submitWith(fields: FormSchema['fields'], initialValues: Record<string, unknown>, settings = {}) {
    const onSubmit = vi.fn();
    const onError = vi.fn();
    const store = createFormStore(
      { id: 'f', version: '1.0', settings, fields },
      { registry, initialValues, onSubmit, onError }
    );
    await store.getState().submit();
    return { onSubmit, onError, store };
  }

  it('does not block submit on a required field a condition disables (probe P2)', async () => {
    const { onSubmit, onError } = await submitWith(
      [
        { id: 's', name: 'sameAsBilling', type: 'checkbox' },
        {
          id: 'a',
          name: 'shippingAddress',
          type: 'text',
          props: { required: true },
          conditions: [{ when: when('sameAsBilling', true), then: { action: 'disable' } }],
        },
      ],
      { sameAsBilling: true }
    );
    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledWith({ sameAsBilling: true, shippingAddress: '' });
  });

  it('does not block submit on a statically disabled required field', async () => {
    const { onSubmit } = await submitWith(
      [{ id: 'a', name: 'locked', type: 'text', props: { required: true, disabled: true } }],
      {}
    );
    expect(onSubmit).toHaveBeenCalled();
  });

  it('enforces required set by a condition (probe P3a)', async () => {
    const { onSubmit, onError } = await submitWith(
      [
        { id: 't', name: 'customerType', type: 'text' },
        {
          id: 'v',
          name: 'vatNumber',
          type: 'text',
          conditions: [
            { when: when('customerType', 'business'), then: { action: 'setProps', props: { required: true } } },
          ],
        },
      ],
      { customerType: 'business' }
    );
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ vatNumber: 'This field is required' });
  });

  it('lifts required a condition relaxes, even with a declared required rule (probe P3b)', async () => {
    const { onSubmit, onError } = await submitWith(
      [
        { id: 't', name: 'customerType', type: 'text' },
        {
          id: 'v',
          name: 'vatNumber',
          type: 'text',
          props: { required: true },
          validation: [{ type: 'required', message: 'VAT number please' }],
          conditions: [
            { when: when('customerType', 'personal'), then: { action: 'setProps', props: { required: false } } },
          ],
        },
      ],
      { customerType: 'personal' }
    );
    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalled();
  });

  it('keeps a declared required rule’s message when a condition requires the field', async () => {
    const { onError } = await submitWith(
      [
        { id: 't', name: 'customerType', type: 'text' },
        {
          id: 'v',
          name: 'vatNumber',
          type: 'text',
          validation: [{ type: 'required', message: 'VAT number please' }],
          conditions: [
            { when: when('customerType', 'personal'), then: { action: 'setProps', props: { required: false } } },
          ],
        },
      ],
      { customerType: 'business' }
    );
    expect(onError).toHaveBeenCalledWith({ vatNumber: 'VAT number please' });
  });

  it('derives the type’s rules from the props a condition sets', async () => {
    registry.register({
      type: 'number',
      component: (() => null) as never,
      label: 'Number',
      category: 'field',
      defaultValue: null,
      impliedRules: (p) => (p.min !== undefined ? [{ type: 'min', value: p.min }] : []),
    });
    const { onError } = await submitWith(
      [
        { id: 't', name: 'plan', type: 'text' },
        {
          id: 'n',
          name: 'seats',
          type: 'number',
          conditions: [{ when: when('plan', 'team'), then: { action: 'setProps', props: { min: 5 } } }],
        },
      ],
      { plan: 'team', seats: 2 }
    );
    expect(onError).toHaveBeenCalledWith({ seats: expect.stringMatching(/5/) });
  });

  it('leaves the value of a field a condition hides out of the payload (probe P4)', async () => {
    const ssn = {
      id: 'ssn',
      name: 'ssn',
      type: 'text',
      conditions: [
        { when: when('country', 'US'), then: { action: 'show' as const }, else: { action: 'hide' as const } },
      ],
    };
    const { onSubmit, store } = await submitWith(
      [{ id: 'c', name: 'country', type: 'text' }, ssn],
      { country: 'US', ssn: '123-45-6789' }
    );
    expect(onSubmit).toHaveBeenLastCalledWith({ country: 'US', ssn: '123-45-6789' });

    // Typed while shown, then hidden: the backend must not receive it.
    store.getState().setValue('country', 'UK');
    await store.getState().submit();
    expect(onSubmit).toHaveBeenLastCalledWith({ country: 'UK' });
  });

  it('submits hidden values when the form asks for them', async () => {
    const { onSubmit } = await submitWith(
      [
        { id: 'c', name: 'country', type: 'text' },
        {
          id: 'ssn',
          name: 'ssn',
          type: 'text',
          conditions: [
            { when: when('country', 'US'), then: { action: 'show' }, else: { action: 'hide' } },
          ],
        },
      ],
      { country: 'UK', ssn: '123-45-6789' },
      { submitHiddenFields: true }
    );
    expect(onSubmit).toHaveBeenCalledWith({ country: 'UK', ssn: '123-45-6789' });
  });

  it('leaves out the fields of a hidden section, and a hidden field inside a repeater item', async () => {
    registry.register({
      type: 'panel',
      component: (() => null) as never,
      label: 'Panel',
      category: 'structure',
      isInput: false,
      isContainer: true,
    });
    registry.register({
      type: 'repeater',
      component: (() => null) as never,
      label: 'Repeater',
      category: 'advanced',
      isContainer: true,
      ownsChildValues: true,
      defaultValue: () => [],
    });
    const { onSubmit } = await submitWith(
      [
        { id: 'b', name: 'isBusiness', type: 'checkbox' },
        {
          id: 'p',
          type: 'panel',
          conditions: [{ when: when('isBusiness', true), then: { action: 'show' } }],
          children: [{ id: 'co', name: 'company', type: 'text' }],
        },
        {
          id: 'r',
          name: 'lines',
          type: 'repeater',
          children: [
            { id: 'k', name: 'kind', type: 'text' },
            {
              id: 'sn',
              name: 'serial',
              type: 'text',
              conditions: [{ when: when('kind', 'hardware'), then: { action: 'show' } }],
            },
          ],
        },
      ],
      {
        isBusiness: false,
        company: 'Acme',
        lines: [
          { kind: 'hardware', serial: 'A1' },
          { kind: 'licence', serial: 'stale' },
        ],
      }
    );
    expect(onSubmit).toHaveBeenCalledWith({
      isBusiness: false,
      lines: [{ kind: 'hardware', serial: 'A1' }, { kind: 'licence' }],
    });
  });
});

describe('one submit at a time (CORE-08, CORE-18)', () => {
  const schema: FormSchema = { id: 'f', version: '1.0', fields: [{ id: 'a', name: 'email', type: 'text' }] };

  it('runs onSubmit once for overlapping submits (probe P5)', async () => {
    let finish: () => void = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const store = createFormStore(schema, { registry, onSubmit });

    // Enter pressed twice, or a double click, while the request is out.
    const first = store.getState().submit();
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    const second = store.getState().submit();
    finish();
    await Promise.all([first, second]);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(store.getState().isSubmitting).toBe(false);

    // Once it has settled, the form can be submitted again.
    const third = store.getState().submit();
    await vi.waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(2));
    finish();
    await third;
  });

  it('keeps the error a failed onSubmit threw, until the next submit', async () => {
    let fail = true;
    const store = createFormStore(schema, {
      registry,
      onError: () => {},
      onSubmit: () => (fail ? Promise.reject(new Error('500 from API')) : Promise.resolve()),
    });

    await store.getState().submit().catch(() => {});
    expect(store.getState().submitError).toBe('500 from API');

    fail = false;
    await store.getState().submit();
    expect(store.getState().submitError).toBeUndefined();
  });
});

describe('derived values (CORE-11, CORE-13, CORE-14, CORE-26)', () => {
  const computed = (expression: (ctx: { values: Record<string, unknown> }) => unknown, dependencies: string[] = []) =>
    ({ expression, dependencies }) as unknown as NonNullable<FormSchema['fields'][number]['computed']>;

  it('computes each repeater row’s own total, though no row is rendered (CORE-13)', async () => {
    registry.register({
      type: 'repeater',
      component: (() => null) as never,
      label: 'Repeater',
      category: 'advanced',
      isContainer: true,
      ownsChildValues: true,
      defaultValue: () => [],
    });
    const onSubmit = vi.fn();
    const store = createFormStore(
      {
        id: 'f',
        version: '1.0',
        fields: [
          {
            id: 'lines',
            name: 'lines',
            type: 'repeater',
            children: [
              { id: 'q', name: 'qty', type: 'text' },
              { id: 'p', name: 'price', type: 'text' },
              {
                id: 't',
                name: 'total',
                type: 'text',
                computed: computed(({ values }) => Number(values.qty) * Number(values.price), ['qty', 'price']),
              },
            ],
          },
        ],
      },
      { registry, onSubmit, initialValues: { lines: [{ qty: 2, price: 5 }] } }
    );

    expect(store.getState().values.lines).toEqual([{ qty: 2, price: 5, total: 10 }]);
    store.getState().setValue('lines', [{ qty: 2, price: 5, total: 10 }, { qty: 3, price: 4 }]);
    await store.getState().submit();
    expect(onSubmit).toHaveBeenCalledWith({
      lines: [
        { qty: 2, price: 5, total: 10 },
        { qty: 3, price: 4, total: 12 },
      ],
    });
  });

  it('refuses a declared cycle by name, and leaves those fields alone', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = createFormStore(
      {
        id: 'f',
        version: '1.0',
        fields: [
          { id: 'a', name: 'a', type: 'text', defaultValue: 1, computed: computed(({ values }) => Number(values.b) + 1, ['b']) },
          { id: 'b', name: 'b', type: 'text', defaultValue: 1, computed: computed(({ values }) => Number(values.a) + 1, ['a']) },
          { id: 'c', name: 'c', type: 'text', computed: computed(() => 'still computed') },
        ],
      },
      { registry }
    );
    expect(error).toHaveBeenCalledWith(expect.stringContaining('a → b → a'));
    expect(store.getState().values).toEqual({ a: 1, b: 1, c: 'still computed' });
  });

  it('derives with the change that caused it, in one update, without marking the form dirty', () => {
    const onChange = vi.fn();
    const store = createFormStore(
      {
        id: 'f',
        version: '1.0',
        fields: [
          { id: 'q', name: 'qty', type: 'text', defaultValue: 1 },
          { id: 't', name: 'total', type: 'text', computed: computed(({ values }) => Number(values.qty) * 10, ['qty']) },
        ],
      },
      { registry, onChange }
    );
    expect(store.getState().values).toEqual({ qty: 1, total: 10 });
    expect(store.getState().isDirty).toBe(false);

    store.getState().setValue('qty', 3);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ qty: 3, total: 30 });
    expect(store.getState().dirty).toEqual({ qty: true, total: false });
  });
});
