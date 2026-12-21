import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import useBuilderStore from './index';
import { clickInsertTarget, createField, insertWithRules, resolveTarget } from './structure';
import { findPath, getAtPath } from './paths';

/**
 * Structural rules for placing fields.
 *
 * Tabs render only Tab children and a Wizard only Wizard Steps. A field
 * dropped straight onto either used to be saved and never shown, and a Tab
 * dropped outside Tabs rendered as nothing — the audit found users dropping
 * again and again, building up hidden fields.
 */

beforeAll(() => registerAllComponents());

let next = 0;
const makeId = () => `id-${++next}`;
beforeEach(() => {
  next = 0;
});

const text = (id: string): FieldDefinition => ({
  id,
  name: id,
  type: 'text',
  props: { label: id },
});
const at = (fields: FieldDefinition[], id: string) => getAtPath(fields, findPath(fields, id)!)!;
const ids = (fields: FieldDefinition[] = []) => fields.map(f => f.id);

describe('createField', () => {
  it('gives a Tabs its first tab', () => {
    const tabs = createField('tabs', undefined, makeId);
    expect(tabs.children?.map(c => c.type)).toEqual(['tab']);
    expect(tabs.children?.[0].props?.label).toBe('Tab 1');
  });

  it('gives a Wizard its first step', () => {
    const wizard = createField('wizard', undefined, makeId);
    expect(wizard.children?.map(c => c.type)).toEqual(['wizardStep']);
  });

  it('never shares nested props with the registry default', () => {
    const a = createField('select', undefined, makeId);
    const b = createField('select', undefined, makeId);
    expect(a.props?.options).not.toBe(b.props?.options);
  });
});

describe('insertWithRules', () => {
  it('routes a field dropped on Tabs into its last tab', () => {
    const tabs = createField('tabs', undefined, makeId);
    const result = insertWithRules([tabs], text('email'), { parentId: tabs.id }, makeId);

    const [tab] = at(result, tabs.id).children!;
    expect(tab.type).toBe('tab');
    expect(ids(tab.children)).toEqual(['email']);
  });

  it('creates a tab for the field when Tabs has none', () => {
    const tabs: FieldDefinition = { id: 'tabs', type: 'tabs', children: [] };
    const result = insertWithRules([tabs], text('email'), { parentId: 'tabs' }, makeId);

    const children = at(result, 'tabs').children!;
    expect(children.map(c => c.type)).toEqual(['tab']);
    expect(ids(children[0].children)).toEqual(['email']);
  });

  it('wraps a Tab dropped outside Tabs in a new Tabs', () => {
    const tab = createField('tab', undefined, makeId);
    const result = insertWithRules([text('a')], tab, { parentId: null }, makeId);

    expect(result.map(f => f.type)).toEqual(['text', 'tabs']);
    expect(ids(result[1].children)).toEqual([tab.id]);
  });

  it('makes a Tab dropped among a tab’s fields the next tab', () => {
    const fields: FieldDefinition[] = [
      {
        id: 'tabs',
        type: 'tabs',
        children: [{ id: 't1', type: 'tab', children: [text('inside')] }],
      },
    ];
    const tab = createField('tab', undefined, makeId);
    const result = insertWithRules(fields, tab, { parentId: 't1' }, makeId);

    expect(ids(at(result, 'tabs').children)).toEqual(['t1', tab.id]);
    expect(ids(at(result, 't1').children)).toEqual(['inside']);
  });

  it('routes a field dropped on a Wizard into its last step', () => {
    const wizard = createField('wizard', undefined, makeId);
    const result = insertWithRules([wizard], text('name'), { parentId: wizard.id }, makeId);
    expect(ids(at(result, wizard.id).children![0].children)).toEqual(['name']);
  });

  it('routes a field dropped on Columns, between its columns, into its last column', () => {
    const columns = createField('columnGroup', undefined, makeId);
    expect(columns.children?.map(c => c.type)).toEqual(['column', 'column']);
    const result = insertWithRules([columns], text('email'), { parentId: columns.id }, makeId);

    const children = at(result, columns.id).children!;
    expect(children.map(c => c.type)).toEqual(['column', 'column']);
    expect(ids(children[1].children)).toEqual(['email']);
  });

  it('keeps a Columns of cells a grid of cells, and never routes into a Header Cell', () => {
    const grid: FieldDefinition = {
      id: 'g',
      type: 'columnGroup',
      children: [
        { id: 'h', type: 'headerCell', props: { label: 'Item' } },
        { id: 'c', type: 'cell', children: [] },
      ],
    };
    const header = createField('headerCell', undefined, makeId);
    const withHeader = insertWithRules([grid], header, { parentId: 'g' }, makeId);
    expect(ids(at(withHeader, 'g').children)).toEqual(['h', 'c', header.id]);

    const result = insertWithRules(withHeader, text('qty'), { parentId: 'g' }, makeId);
    expect(ids(at(result, 'c').children)).toEqual(['qty']);
    expect(ids(at(result, 'g').children)).toEqual(['h', 'c', header.id]);
  });

  it('leaves ordinary containers alone', () => {
    const panel: FieldDefinition = { id: 'p', type: 'panel', children: [] };
    const result = insertWithRules([panel], text('x'), { parentId: 'p' }, makeId);
    expect(ids(at(result, 'p').children)).toEqual(['x']);
  });
});

describe('anchored targets', () => {
  const fields = [text('a'), { id: 'box', type: 'container', children: [text('b1'), text('b2')] }];

  it('resolves "before" to the anchor’s own index and depth', () => {
    expect(resolveTarget(fields, { anchorId: 'b2', position: 'before' })).toEqual({
      parentId: 'box',
      index: 1,
    });
  });

  it('resolves "after" to the next index', () => {
    expect(resolveTarget(fields, { anchorId: 'a', position: 'after' })).toEqual({
      parentId: null,
      index: 1,
    });
  });

  it('inserts after a nested field, inside its container', () => {
    const result = insertWithRules(
      fields,
      text('new'),
      { anchorId: 'b1', position: 'after' },
      makeId
    );
    expect(ids(at(result, 'box').children)).toEqual(['b1', 'new', 'b2']);
  });
});

describe('placeField (moving)', () => {
  function load(fields: FieldDefinition[]) {
    const schema: FormSchema = { id: 'f', version: '1.0.0', fields, settings: {} };
    useBuilderStore.setState({ schema, history: [schema], historyIndex: 0, selectedFieldId: null });
  }
  const top = () => ids(useBuilderStore.getState().schema.fields);

  it('drops before the anchor', () => {
    load([text('a'), text('b'), text('c')]);
    useBuilderStore.getState().placeField('c', { anchorId: 'a', position: 'before' });
    expect(top()).toEqual(['c', 'a', 'b']);
  });

  it('drops after the anchor, which the old index-based move could not do', () => {
    // Every drop used to insert before its target, so nothing could be
    // placed directly after the field under the pointer.
    load([text('a'), text('b'), text('c')]);
    useBuilderStore.getState().placeField('a', { anchorId: 'c', position: 'after' });
    expect(top()).toEqual(['b', 'c', 'a']);
  });

  it('resolves the anchor after removal, so moving down by one works', () => {
    load([text('a'), text('b'), text('c')]);
    useBuilderStore.getState().placeField('a', { anchorId: 'b', position: 'after' });
    expect(top()).toEqual(['b', 'a', 'c']);
  });

  it('refuses to move a container after its own child', () => {
    load([{ id: 'box', type: 'container', children: [text('inner')] }]);
    useBuilderStore.getState().placeField('box', { anchorId: 'inner', position: 'after' });
    expect(top()).toEqual(['box']);
    expect(ids(useBuilderStore.getState().schema.fields[0].children)).toEqual(['inner']);
  });
});

describe('clickInsertTarget', () => {
  const fields = [text('a'), { id: 'panel', type: 'panel', children: [text('p1')] }];

  it('appends to the form with nothing selected', () => {
    expect(clickInsertTarget(fields, null, null)).toEqual({ parentId: null });
  });

  it('goes inside a container the user selected', () => {
    expect(clickInsertTarget(fields, 'panel', 'user')).toEqual({ parentId: 'panel' });
  });

  it('goes after a container that is selected only because it was just added', () => {
    // Otherwise each click nested one level deeper than the last.
    expect(clickInsertTarget(fields, 'panel', 'insert')).toEqual({
      anchorId: 'panel',
      position: 'after',
    });
  });

  it('goes after a selected field, at its depth', () => {
    expect(clickInsertTarget(fields, 'p1', 'user')).toEqual({ anchorId: 'p1', position: 'after' });
  });

  it('marks an insert as the source of the selection', () => {
    useBuilderStore.setState({
      schema: { id: 'f', version: '1.0.0', fields: [], settings: {} },
      selectedFieldId: null,
    });
    const { insertField, createField: make } = useBuilderStore.getState();
    insertField(make('panel'), { parentId: null });
    expect(useBuilderStore.getState().selectionSource).toBe('insert');

    useBuilderStore.getState().selectField(useBuilderStore.getState().selectedFieldId);
    expect(useBuilderStore.getState().selectionSource).toBe('user');
  });
});

describe('paste (BLD-23)', () => {
  const tabsForm = (): FormSchema => ({
    id: 'f',
    version: '1',
    fields: [
      { id: 'tabs', type: 'tabs', children: [{ id: 't1', type: 'tab', props: { label: 'One' }, children: [text('a')] }] },
      text('b'),
    ],
  });
  const load = (schema: FormSchema) => useBuilderStore.setState({ schema, history: [schema], historyIndex: 0, selectedFieldId: null, selectionSource: null, clipboard: null });

  it('puts a pasted tab inside tabs, not at the root as an orphan', () => {
    load(tabsForm());
    const store = useBuilderStore.getState();
    store.copyField('t1');
    store.selectField('b');
    store.pasteField();
    // Beside a root field, it arrives in a Tabs of its own; never bare.
    expect(useBuilderStore.getState().schema.fields.map((f) => f.type)).toEqual(['tabs', 'text', 'tabs']);

    load(tabsForm());
    useBuilderStore.getState().copyField('t1');
    useBuilderStore.getState().selectField('tabs');
    useBuilderStore.getState().pasteField();
    const { fields } = useBuilderStore.getState().schema;
    expect(fields.map((f) => f.type)).toEqual(['tabs', 'text']);
    expect(at(fields, 'tabs').children!.map((c) => c.type)).toEqual(['tab', 'tab']);
  });

  it('puts a pasted field after the selection, at its depth', () => {
    load(tabsForm());
    const store = useBuilderStore.getState();
    store.copyField('b');
    store.selectField('a');
    store.pasteField();
    const { fields } = useBuilderStore.getState().schema;
    expect(at(fields, 't1').children).toHaveLength(2);
    expect(useBuilderStore.getState().selectionSource).toBe('insert');
  });
});

describe('store invariants (BLD-39)', () => {
  const load = (fields: FieldDefinition[]) => {
    const schema: FormSchema = { id: 'f', version: '1', fields };
    useBuilderStore.setState({ schema, history: [schema], historyIndex: 0, selectedFieldId: null, selectionSource: null, clipboard: null });
  };

  it('lets go of a selection inside a container that is deleted', () => {
    load([{ id: 'p', type: 'panel', children: [text('a')] }]);
    useBuilderStore.getState().selectField('a');
    useBuilderStore.getState().removeField('p');
    expect(useBuilderStore.getState().selectedFieldId).toBeNull();
  });

  it('keeps the last tab of a Tabs', () => {
    load([{ id: 'tabs', type: 'tabs', children: [{ id: 't1', type: 'tab', props: { label: 'One' }, children: [] }] }]);
    useBuilderStore.getState().removeField('t1');
    expect(at(useBuilderStore.getState().schema.fields, 'tabs').children).toHaveLength(1);
  });

  it('marks a duplicate as inserted, not chosen', () => {
    load([text('a')]);
    useBuilderStore.getState().selectField('a');
    useBuilderStore.getState().duplicateField('a');
    expect(useBuilderStore.getState().selectionSource).toBe('insert');
  });

  it('gives every inserted field an id, children included', () => {
    load([]);
    useBuilderStore.getState().insertField({ type: 'panel', children: [{ type: 'text', props: { label: 'X' } } as FieldDefinition] } as FieldDefinition, { parentId: null });
    const [panel] = useBuilderStore.getState().schema.fields;
    expect(panel.id).toBeTruthy();
    expect(panel.children?.[0].id).toBeTruthy();
  });
});
