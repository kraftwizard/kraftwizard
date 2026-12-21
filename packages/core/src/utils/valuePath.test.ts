import { describe, it, expect } from 'vitest';
import { deleteIn, getIn, hasIn, isRecord, overlaySections, setIn } from './valuePath';

/**
 * Values by path: an embedded form's fields live in a record under the
 * embed's key, so the same section embedded twice keeps two sets of values.
 */

const values = { name: 'Ada', billing: { street: '1 Main', geo: { lat: 1 } }, tags: ['a'], none: undefined };

describe('reading', () => {
  it('follows records and stops at anything else', () => {
    expect(getIn(values, ['billing', 'geo', 'lat'])).toBe(1);
    expect(getIn(values, ['billing', 'missing', 'x'])).toBeUndefined();
    expect(getIn(values, ['tags', '0'])).toBeUndefined(); // arrays are not sections
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
  });

  it('tells a present undefined from a missing key', () => {
    expect(hasIn(values, ['none'])).toBe(true);
    expect(hasIn(values, ['missing'])).toBe(false);
    expect(hasIn(values, ['name', 'length'])).toBe(false);
  });
});

describe('writing', () => {
  it('copies on the way down and creates missing records', () => {
    const next = setIn(values, ['shipping', 'street'], '2 Side');
    expect(next.shipping).toEqual({ street: '2 Side' });
    expect(next.billing).toBe(values.billing);
    expect(values).not.toHaveProperty('shipping');

    const replaced = setIn(values, ['name', 'first'], 'A');
    expect(replaced.name).toEqual({ first: 'A' });
  });

  it('removes a value, returning the same object when there is nothing to remove', () => {
    const next = deleteIn(values, ['billing', 'geo', 'lat']);
    expect(next.billing).toEqual({ street: '1 Main', geo: {} });
    expect(values.billing.geo).toEqual({ lat: 1 });
    expect(deleteIn(values, ['missing'])).toBe(values);
    expect(deleteIn(values, ['name', 'first'])).toBe(values);
    expect(deleteIn(values, ['billing', 'geo', 'nope'])).toBe(values);
    expect(deleteIn(values, ['name'])).not.toHaveProperty('name');
  });
});

describe('overlaySections', () => {
  it('lays each enclosing section’s record over the form’s, innermost last', () => {
    const form = { name: 'host', billing: { name: 'billing', inner: { name: 'inner' } } };
    expect(overlaySections(form, ['billing']).name).toBe('billing');
    expect(overlaySections(form, ['billing', 'inner']).name).toBe('inner');
    expect(overlaySections(form, ['missing', 'inner']).name).toBe('host');
  });
});
