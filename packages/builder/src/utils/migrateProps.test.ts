import { describe, it, expect, beforeAll } from 'vitest';
import type { FieldDefinition } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { migrateLegacyProps } from './migrateProps';

beforeAll(() => registerAllComponents());

/** Forms saved by the old properties panel used keys no component read. */
describe('migrateLegacyProps', () => {
  const one = (field: FieldDefinition) => migrateLegacyProps([field])[0].props;

  it.each([
    ['button', { actionType: 'reset' }, { buttonType: 'reset' }],
    ['image', { imgWidth: '300px', imgHeight: '200px' }, { width: '300px', height: '200px' }],
    ['link', { openInNewTab: true }, { target: '_blank' }],
    ['numberFormat', { decimals: 3 }, { decimalPlaces: 3 }],
    ['time', { timeFormat: '24h' }, { use24Hour: true }],
    ['panel', { title: 'Billing' }, { label: 'Billing' }],
    ['progress', { showLabel: false }, { showValue: false }],
  ])('%s: %j → %j', (type, props, expected) => {
    expect(one({ id: 'f', type, props })).toEqual(expected);
  });

  it('keeps a value already under the new key', () => {
    expect(one({ id: 'f', type: 'button', props: { actionType: 'reset', buttonType: 'submit' } })).toEqual({
      buttonType: 'submit',
    });
  });

  it('migrates nested fields and leaves clean ones untouched', () => {
    const clean: FieldDefinition = { id: 'c', type: 'text', props: { label: 'A' } };
    const [panel] = migrateLegacyProps([
      { id: 'p', type: 'panel', props: {}, children: [clean, { id: 'i', type: 'image', props: { imgWidth: '10px' } }] },
    ]);
    expect(panel.children![0]).toBe(clean);
    expect(panel.children![1].props).toEqual({ width: '10px' });
  });
});
