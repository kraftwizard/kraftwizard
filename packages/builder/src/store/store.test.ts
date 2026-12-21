import { describe, it, expect, beforeEach } from 'vitest';
import useBuilderStore from './index';
import { findPath, getAtPath, slugifyName, uniqueName, flattenFields } from './paths';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';

/** A form with a container holding two children, plus a top-level field. */
function nestedSchema(): FormSchema {
  return {
    id: 'form-1',
    version: '1.0.0',
    title: 'Test',
    fields: [
      { id: 'top', name: 'top', type: 'text', props: { label: 'Top' } },
      {
        id: 'box',
        name: 'box',
        type: 'container',
        props: { label: 'Box' },
        children: [
          { id: 'inner-a', name: 'innerA', type: 'text', props: { label: 'Inner A' } },
          { id: 'inner-b', name: 'innerB', type: 'text', props: { label: 'Inner B' } },
        ],
      },
    ],
    settings: {},
  };
}

function load(schema: FormSchema) {
  useBuilderStore.setState({
    schema,
    history: [schema],
    historyIndex: 0,
    canUndo: false,
    canRedo: false,
    selectedFieldId: null,
    clipboard: null,
  });
}

beforeEach(() => load(nestedSchema()));

describe('path helpers', () => {
  it('finds nested fields', () => {
    const { schema } = useBuilderStore.getState();
    expect(findPath(schema.fields, 'top')).toEqual([0]);
    expect(findPath(schema.fields, 'inner-b')).toEqual([1, 1]);
    expect(findPath(schema.fields, 'nope')).toBeNull();
  });

  it('reads a field at a path', () => {
    const { schema } = useBuilderStore.getState();
    expect(getAtPath(schema.fields, [1, 0])?.id).toBe('inner-a');
  });
});

describe('recursive field actions', () => {
  // Every one of these previously searched only `schema.fields`, so they
  // silently did nothing for a field inside a container.

  it('updates a nested field', () => {
    useBuilderStore.getState().updateField('inner-a', { label: 'Renamed' });
    const { schema } = useBuilderStore.getState();
    expect(getAtPath(schema.fields, [1, 0])?.label).toBe('Renamed');
  });

  it('duplicates a nested field next to the original, at its own depth', () => {
    useBuilderStore.getState().duplicateField('inner-a');
    const { schema } = useBuilderStore.getState();
    const box = schema.fields[1];

    expect(box.children).toHaveLength(3);
    expect(box.children?.[1].props?.label).toBe('Inner A');
    // The clone gets a fresh id and a non-colliding name.
    expect(box.children?.[1].id).not.toBe('inner-a');
    expect(box.children?.[1].name).not.toBe('innerA');
    // Top level is untouched.
    expect(schema.fields).toHaveLength(2);
  });

  it('removes a nested field', () => {
    useBuilderStore.getState().removeField('inner-a');
    const { schema } = useBuilderStore.getState();
    expect(schema.fields[1].children).toHaveLength(1);
    expect(schema.fields[1].children?.[0].id).toBe('inner-b');
  });

  it('sets layout on a nested field', () => {
    useBuilderStore.getState().setFieldLayout('inner-b', { columnSpan: 6, row: 2 });
    const { schema } = useBuilderStore.getState();
    expect(getAtPath(schema.fields, [1, 1])?.props?.columnSpan).toBe(6);
    expect(getAtPath(schema.fields, [1, 1])?.props?.row).toBe(2);
  });

  it('adds validation and conditional rules to a nested field', () => {
    const store = useBuilderStore.getState();
    store.addValidationRule('inner-a', { type: 'required' });
    store.addConditionalRule('inner-a', {
      when: { field: 'top', operator: 'equals', value: 'x' },
      then: { action: 'hide' },
    });

    const field = getAtPath(useBuilderStore.getState().schema.fields, [1, 0]);
    expect(field?.validation).toHaveLength(1);
    expect(field?.conditions).toHaveLength(1);
  });
});

describe('moveFieldTo', () => {
  it('moves a top-level field into a container', () => {
    useBuilderStore.getState().moveFieldTo('top', { parentId: 'box', index: 0 });
    const { schema } = useBuilderStore.getState();

    // `box` is now the only top-level field, with `top` as its first child.
    expect(schema.fields).toHaveLength(1);
    expect(schema.fields[0].id).toBe('box');
    expect(schema.fields[0].children?.map((c) => c.id)).toEqual(['top', 'inner-a', 'inner-b']);
  });

  it('moves a nested field back out to the top level', () => {
    useBuilderStore.getState().moveFieldTo('inner-a', { parentId: null, index: 0 });
    const { schema } = useBuilderStore.getState();

    expect(schema.fields.map((f) => f.id)).toEqual(['inner-a', 'top', 'box']);
    expect(schema.fields[2].children).toHaveLength(1);
  });

  it('reorders within the same parent', () => {
    useBuilderStore.getState().moveFieldTo('inner-a', { parentId: 'box', index: 2 });
    const { schema } = useBuilderStore.getState();
    expect(schema.fields[1].children?.map((c) => c.id)).toEqual(['inner-b', 'inner-a']);
  });

  it('refuses to drop a container inside itself', () => {
    const before = useBuilderStore.getState().schema;
    useBuilderStore.getState().moveFieldTo('box', { parentId: 'box', index: 0 });
    expect(useBuilderStore.getState().schema).toBe(before);
  });

  it('leaves the field where it was when the destination does not exist (BLD-08)', () => {
    // The source was removed before the destination was checked, so a drop
    // on a target that resolved to nothing deleted the field and committed.
    const before = useBuilderStore.getState().schema;
    useBuilderStore.getState().placeField('top', { parentId: 'missing' });
    useBuilderStore.getState().placeField('inner-a', { anchorId: 'missing', position: 'after' });
    expect(useBuilderStore.getState().schema).toBe(before);
    expect(useBuilderStore.getState().canUndo).toBe(false);
  });

  it('refuses to drop a container into its own descendant', () => {
    // This would detach the whole branch from the tree.
    const before = useBuilderStore.getState().schema;
    useBuilderStore.getState().moveFieldTo('box', { parentId: 'inner-a', index: 0 });
    expect(useBuilderStore.getState().schema).toBe(before);
  });
});

describe('nudgeField', () => {
  // The keyboard and single-pointer alternative to dragging (BLD-15).
  it('moves a field one place among its siblings, inside a container too', () => {
    useBuilderStore.getState().nudgeField('inner-a', 'down');
    expect(useBuilderStore.getState().schema.fields[1].children?.map((c) => c.id)).toEqual(['inner-b', 'inner-a']);

    useBuilderStore.getState().nudgeField('box', 'up');
    expect(useBuilderStore.getState().schema.fields.map((f) => f.id)).toEqual(['box', 'top']);
  });

  it('does nothing at either end, rather than leaving its container', () => {
    const before = useBuilderStore.getState().schema;
    useBuilderStore.getState().nudgeField('inner-a', 'up');
    useBuilderStore.getState().nudgeField('inner-b', 'down');
    useBuilderStore.getState().nudgeField('top', 'up');
    expect(useBuilderStore.getState().schema).toBe(before);
  });
});

describe('references follow a renamed or duplicated field (BLD-07)', () => {
  // `renameField` rewrote only `field.name`: a condition on `country`, an
  // action aimed at it and an expression reading it kept the old name, so
  // renaming `country` to `countryCode` silently switched off "show State
  // when country is US". Duplicating copied conditions verbatim, so a copied
  // Address section followed the original section's inputs.
  const when = (field: string) => ({ field, operator: 'equals' as const, value: 'US' });
  const field = (path: number[]) => getAtPath(useBuilderStore.getState().schema.fields, path)!;

  beforeEach(() => {
    registerAllComponents();
    load({
      id: 'refs',
      version: '1',
      settings: {},
      fields: [
        { id: 'c', name: 'country', type: 'text', props: { label: 'Country' } },
        {
          id: 's',
          name: 'state',
          type: 'text',
          conditions: [
            {
              when: { ...when('country'), and: [when('country')], or: [when('elsewhere')] },
              then: { action: 'show' },
            },
          ],
          actions: { onChange: [{ type: 'copyValue', params: { targetField: 'country' } }] },
        },
        {
          id: 'total',
          name: 'total',
          type: 'number',
          computed: {
            expression: "country == 'US' ? rates.country + $('country') : 'country'",
            dependencies: ['country'],
          },
          dependencies: ['country'],
        },
        {
          id: 'r',
          name: 'people',
          type: 'repeater',
          children: [
            { id: 'pc', name: 'country', type: 'text' },
            { id: 'pn', name: 'note', type: 'text', conditions: [{ when: when('country'), then: { action: 'show' } }] },
          ],
        },
      ],
    });
  });

  it('rewrites conditions, actions, expressions and dependencies on rename', () => {
    expect(useBuilderStore.getState().renameField('c', 'countryCode')).toBeNull();

    const state = field([1]);
    expect(state.conditions![0].when).toMatchObject({
      field: 'countryCode',
      and: [{ field: 'countryCode' }],
      or: [{ field: 'elsewhere' }],
    });
    expect(state.actions!.onChange![0].params).toEqual({ targetField: 'countryCode' });

    const total = field([2]);
    // Not a property of something else, and not text in a string — but the
    // argument of `$()` is a reference.
    expect(total.computed!.expression).toBe("countryCode == 'US' ? rates.country + $('countryCode') : 'country'");
    expect(total.computed!.dependencies).toEqual(['countryCode']);
    expect(total.dependencies).toEqual(['countryCode']);

    // An item's own `country` is a different field: its rule keeps reading it.
    expect(field([3, 1]).conditions![0].when.field).toBe('country');
  });

  it('reads a name that is not an identifier through `$()`', () => {
    useBuilderStore.getState().renameField('c', 'country-code');
    expect(field([2]).computed!.expression).toBe(
      "$('country-code') == 'US' ? rates.country + $('country-code') : 'country'"
    );
  });

  it('renames within an item template without touching the form outside it', () => {
    useBuilderStore.getState().renameField('pc', 'homeCountry');
    expect(field([3, 1]).conditions![0].when.field).toBe('homeCountry');
    expect(field([1]).conditions![0].when.field).toBe('country');
  });

  it('points a duplicated section at its own fields', () => {
    load({
      id: 'dup',
      version: '1',
      settings: {},
      fields: [
        {
          id: 'addr',
          type: 'panel',
          children: [
            { id: 'ac', name: 'country', type: 'text' },
            { id: 'as', name: 'state', type: 'text', conditions: [{ when: when('country'), then: { action: 'show' } }] },
            { id: 'az', name: 'zip', type: 'text', conditions: [{ when: when('ac'), then: { action: 'show' } }] },
          ],
        },
      ],
    });
    useBuilderStore.getState().duplicateField('addr');
    const [, copy] = useBuilderStore.getState().schema.fields;
    const [copyCountry, copyState, copyZip] = copy.children!;
    expect(copyCountry.name).toBe('country2');
    expect(copyState.conditions![0].when.field).toBe('country2');
    expect(copyZip.conditions![0].when.field).toBe(copyCountry.id);
    // The original still reads its own.
    expect(field([0, 1]).conditions![0].when.field).toBe('country');

    // So does a pasted copy.
    useBuilderStore.getState().copyField('addr');
    useBuilderStore.getState().pasteField();
    const pasted = useBuilderStore.getState().schema.fields[2];
    expect(pasted.children![1].conditions![0].when.field).toBe(pasted.children![0].name);
    expect(pasted.children![2].conditions![0].when.field).toBe(pasted.children![0].id);
  });

  it('keeps an expression’s strings, numbers and calls as they are', () => {
    useBuilderStore.getState().renameField('c', 'sum');
    useBuilderStore.getState().renameField('c', 'land');
    expect(field([2]).computed!.expression).toBe("land == 'US' ? rates.country + $('land') : 'country'");
  });
});

describe('clipboard', () => {
  it('copies and pastes a subtree with fresh ids', () => {
    const store = useBuilderStore.getState();
    store.copyField('box');
    store.pasteField();

    const { schema } = useBuilderStore.getState();
    expect(schema.fields).toHaveLength(3);

    const pasted = schema.fields[2];
    expect(pasted.id).not.toBe('box');
    expect(pasted.children).toHaveLength(2);
    // Children get fresh ids too, or the tree would have duplicates.
    expect(pasted.children?.[0].id).not.toBe('inner-a');
  });

  it('pastes into a container when given one', () => {
    const store = useBuilderStore.getState();
    store.copyField('top');
    store.pasteField('box');
    expect(useBuilderStore.getState().schema.fields[1].children).toHaveLength(3);
  });

  it('does nothing when the clipboard is empty', () => {
    const before = useBuilderStore.getState().schema;
    useBuilderStore.getState().pasteField();
    expect(useBuilderStore.getState().schema).toBe(before);
  });
});

describe('field names', () => {
  it('derives a data key from the label', () => {
    expect(slugifyName('Email Address')).toBe('emailAddress');
    expect(slugifyName('  first-name ')).toBe('firstName');
    expect(slugifyName('Q1: How are you?')).toBe('q1HowAreYou');
    expect(slugifyName('   ')).toBe('');
  });

  it('keeps names unique', () => {
    const { schema } = useBuilderStore.getState();
    expect(uniqueName(schema, 'innerA')).toBe('innerA2');
    expect(uniqueName(schema, 'brandNew')).toBe('brandNew');
    // Excluding the holder lets a field keep its own name.
    expect(uniqueName(schema, 'innerA', 'inner-a')).toBe('innerA');
  });

  it('assigns a name when a field is added', () => {
    const field = { id: '', type: 'text', props: { label: 'Postal Code' } } as FieldDefinition;
    useBuilderStore.getState().addField(field);

    const added = useBuilderStore.getState().schema.fields.at(-1);
    expect(added?.name).toBe('postalCode');
  });

  // Names are checked, not rewritten (BLD-06). Every keystroke used to run
  // through slugify-and-suffix, so `user_id` became `userId`, typing
  // `emailConfirm` beside an `email` gave `email2Confirm`, and no designer
  // could match an existing backend's keys.
  const nameOf = (path: number[]) => getAtPath(useBuilderStore.getState().schema.fields, path)?.name;

  it('keeps a name exactly as written', () => {
    expect(useBuilderStore.getState().renameField('inner-b', 'user_id')).toBeNull();
    expect(nameOf([1, 1])).toBe('user_id');
    expect(useBuilderStore.getState().renameField('inner-b', 'Order-Ref2')).toBeNull();
    expect(nameOf([1, 1])).toBe('Order-Ref2');
  });

  it('refuses, and says why, rather than renaming to something else', () => {
    const { renameField } = useBuilderStore.getState();
    expect(renameField('inner-b', 'innerA')).toMatch(/already/);
    expect(renameField('inner-b', '')).toMatch(/required/);
    expect(renameField('inner-b', 'address.city')).toMatch(/letters, digits/);
    expect(renameField('inner-b', 'first name')).toMatch(/letters, digits/);
    expect(renameField('inner-b', 'constructor')).toMatch(/reserved/);
    expect(nameOf([1, 1])).toBe('innerB');
  });

  it('lets a field keep its own name', () => {
    expect(useBuilderStore.getState().renameField('inner-b', 'innerB')).toBeNull();
  });

  it('gives a new layout field no name, so it takes none from the inputs', () => {
    // A Panel labelled "Email" took `email`, and the Email input added next
    // became `email2`.
    registerAllComponents();
    useBuilderStore.getState().addField({ id: '', type: 'panel', props: { label: 'Email' } } as FieldDefinition);
    useBuilderStore.getState().addField({ id: '', type: 'text', props: { label: 'Email' } } as FieldDefinition);
    const [panel, email] = useBuilderStore.getState().schema.fields.slice(-2);
    expect(panel.name).toBeUndefined();
    expect(email.name).toBe('email');
  });
});

describe('history', () => {
  it('coalesces rapid edits to the same field into one undo step', () => {
    const store = useBuilderStore.getState();
    const startLength = useBuilderStore.getState().history.length;

    store.updateFieldProps('top', { label: 'A' });
    store.updateFieldProps('top', { label: 'AB' });
    store.updateFieldProps('top', { label: 'ABC' });

    // Three keystrokes, one entry — each entry holds a full schema copy.
    expect(useBuilderStore.getState().history.length).toBe(startLength + 1);
    expect(getAtPath(useBuilderStore.getState().schema.fields, [0])?.props?.label).toBe('ABC');
  });

  it('keeps edits to different fields as separate steps', () => {
    const store = useBuilderStore.getState();
    const startLength = useBuilderStore.getState().history.length;

    store.updateFieldProps('top', { label: 'A' });
    store.updateFieldProps('inner-a', { label: 'B' });

    expect(useBuilderStore.getState().history.length).toBe(startLength + 2);
  });

  it('undoes and redoes', () => {
    const store = useBuilderStore.getState();
    store.removeField('top');
    expect(useBuilderStore.getState().schema.fields).toHaveLength(1);

    useBuilderStore.getState().undo();
    expect(useBuilderStore.getState().schema.fields).toHaveLength(2);

    useBuilderStore.getState().redo();
    expect(useBuilderStore.getState().schema.fields).toHaveLength(1);
  });

  it('caps history length', () => {
    const store = useBuilderStore.getState();
    for (let i = 0; i < 80; i++) {
      // Distinct keys defeat coalescing, so each is its own entry.
      store.updateField('top', { label: `L${i}` });
      // Force a new coalesce group.
      useBuilderStore.setState({});
      store.updateFieldProps(i % 2 === 0 ? 'top' : 'inner-a', { label: `P${i}` });
    }
    expect(useBuilderStore.getState().history.length).toBeLessThanOrEqual(50);
  });
});

describe('importSchema', () => {
  it('rejects JSON that is not a KraftWizard schema', () => {
    // The old version JSON.parsed with no validation, so pasting any JSON
    // wiped the canvas.
    expect(() => useBuilderStore.getState().importSchema('{"nope":true}')).toThrow(
      /not a kraftwizard schema/i
    );
    expect(() => useBuilderStore.getState().importSchema('not json')).toThrow(/valid JSON/i);
    // Canvas untouched.
    expect(useBuilderStore.getState().schema.fields).toHaveLength(2);
  });

  it('accepts a valid schema', () => {
    useBuilderStore.getState().importSchema(
      JSON.stringify({ id: 'x', version: '1.0.0', fields: [{ id: 'a', type: 'text' }] })
    );
    expect(useBuilderStore.getState().schema.fields).toHaveLength(1);
  });
});

describe('flattenFields', () => {
  it('walks the whole tree', () => {
    const { schema } = useBuilderStore.getState();
    expect(flattenFields(schema.fields).map((f) => f.id)).toEqual([
      'top',
      'box',
      'inner-a',
      'inner-b',
    ]);
  });
});

describe('form-level edits in the undo history (BLD-24)', () => {
  it('a colour dragged through many values is one undo step', () => {
    const before = useBuilderStore.getState().history.length;
    for (const shade of ['#100000', '#200000', '#300000', '#400000', '#500000']) {
      const { schema } = useBuilderStore.getState();
      useBuilderStore.getState().updateSchema({ settings: { ...schema.settings, theme: { primary: shade } } }, 'theme:primary');
    }
    expect(useBuilderStore.getState().history.length).toBe(before + 1);
  });

  it('typing a title is one undo step by default', () => {
    const before = useBuilderStore.getState().history.length;
    for (const title of ['C', 'Co', 'Con', 'Contact']) useBuilderStore.getState().updateSchema({ title });
    expect(useBuilderStore.getState().history.length).toBe(before + 1);
  });

  it('undoing an insert lets go of the field it selected', () => {
    const store = useBuilderStore.getState();
    store.insertField(store.createField('text'), { parentId: null });
    expect(useBuilderStore.getState().selectedFieldId).not.toBeNull();
    useBuilderStore.getState().undo();
    expect(useBuilderStore.getState().selectedFieldId).toBeNull();
  });
});
