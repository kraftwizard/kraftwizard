import { describe, it, expect } from 'vitest';
import { createFormStore, registerValidator } from './formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import type { FormSchema } from '../types/schema';

/**
 * Slow validators racing the rest of the form (F-06). Each check here waits
 * on a promise the test settles, so the order is the test's, not the
 * machine's: a value typed while submit's check ran was submitted unchecked;
 * a reset during a check got the check's stale error; a repeater row's slow
 * check overwrote a newer one; and a store rebuilt mid-submit let a second
 * press submit again.
 */

const registry = new FieldTypeRegistry();
registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
registry.register({ type: 'repeater', component: (() => null) as never, label: 'Repeater', category: 'structure', defaultValue: () => [], ownsChildValues: true });

/** Checks waiting to be answered, in the order they started. */
const pending: Array<{ value: unknown; answer: () => void }> = [];
registerValidator('slowTaken', (value) => {
  return new Promise((resolve) => {
    pending.push({ value, answer: () => resolve(value === 'taken' ? 'Username taken' : undefined) });
  });
});

/** Let pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
/** Answer every check that has started, oldest first, until none is left. */
async function answerAll() {
  for (let round = 0; round < 10; round++) {
    await settle();
    if (!pending.length) return;
    while (pending.length) pending.shift()!.answer();
  }
}

const schema: FormSchema = {
  id: 's',
  version: '1',
  fields: [
    { id: 'u', name: 'username', type: 'text', validation: [{ type: 'custom', validator: 'slowTaken' }] },
    { id: 'l', name: 'lines', type: 'repeater', children: [{ id: 'sku', name: 'sku', type: 'text', validation: [{ type: 'custom', validator: 'slowTaken' }] }] },
  ],
};

describe('async validation races (F-06)', () => {
  it('submits the values it checked: an edit during the check is checked too', async () => {
    let submitted: Record<string, unknown> | undefined;
    const store = createFormStore(schema, { registry, onSubmit: (values) => void (submitted = values) });
    store.getState().setValue('username', 'free');
    const submit = store.getState().submit();
    await settle();
    // The person keeps typing while "free" is being checked.
    store.getState().setValue('username', 'taken');
    await answerAll();
    await submit;
    expect(submitted).toBeUndefined();
    expect(store.getState().errors.username).toBe('Username taken');
  });

  it('keeps a check started before reset() off the fresh form', async () => {
    const store = createFormStore(schema, { registry });
    store.getState().setValue('username', 'taken');
    const check = store.getState().validateField('username');
    store.getState().reset();
    await answerAll();
    await check;
    expect(store.getState().values.username).toBe('');
    expect(store.getState().errors.username).toBeUndefined();
    expect(store.getState().isValid).toBe(true);
  });

  it('lets only the latest check of a repeater row write its result', async () => {
    const store = createFormStore(schema, { registry, initialValues: { lines: [{ sku: 'taken' }] } });
    const older = store.getState().validateField('lines.0.sku');
    await settle();
    store.getState().setValue('lines', [{ sku: 'ok' }]);
    const newer = store.getState().validateField('lines.0.sku');
    await settle();
    // The newer, quicker check answers first; the older, slower one after.
    pending.pop()!.answer();
    await newer;
    pending.pop()!.answer();
    await older;
    expect(store.getState().errors['lines.0.sku']).toBeUndefined();
  });

  it('carries a running submit into a store rebuilt from this one', async () => {
    let calls = 0;
    let finish!: () => void;
    const onSubmit = () => {
      calls += 1;
      return new Promise<void>((resolve) => (finish = resolve));
    };
    const first = createFormStore(schema, { registry, onSubmit, initialValues: { username: 'free' } });
    const running = first.getState().submit();
    await answerAll();
    expect(calls).toBe(1);

    // The schema changes while onSubmit is waiting: the provider rebuilds the store.
    const second = createFormStore(schema, { registry, onSubmit, from: first, values: first.getState().values });
    expect(second.getState().isSubmitting).toBe(true);
    const again = second.getState().submit();
    await answerAll();
    expect(calls).toBe(1);

    finish();
    await running;
    await again;
    await settle();
    expect(second.getState().isSubmitting).toBe(false);
    // Once it has settled, a new submit is a new submit.
    const later = second.getState().submit();
    await answerAll();
    expect(calls).toBe(2);
    finish();
    await later;
  });
});
