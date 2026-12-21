import { describe, it, expect } from 'vitest';
import { migrateLegacyActions } from './paths';
import type { FieldDefinition } from '@kraftwizard/forms-core';

/**
 * The Actions editor used to write `props.onChangeActions`, which nothing read.
 * Saved schemas must not lose that configuration when the editor moved to the
 * canonical `field.actions`.
 */
describe('migrateLegacyActions', () => {
  it('lifts legacy props onto field.actions', () => {
    const fields: FieldDefinition[] = [
      {
        id: 'a',
        name: 'email',
        type: 'email',
        props: {
          label: 'Email',
          onChangeActions: [{ type: 'onChange', handler: 'copyToField', data: { targetField: 'backup' } }],
        },
      },
    ];

    const [migrated] = migrateLegacyActions(fields);

    expect(migrated.actions?.onChange).toEqual([
      { type: 'copyToField', params: { targetField: 'backup' } },
    ]);
    // The legacy key is removed so it cannot drift back into use.
    expect(migrated.props).not.toHaveProperty('onChangeActions');
    // Unrelated props survive.
    expect(migrated.props?.label).toBe('Email');
  });

  it('migrates every lifecycle event', () => {
    const [migrated] = migrateLegacyActions([
      {
        id: 'a',
        type: 'text',
        props: {
          onChangeActions: [{ handler: 'log' }],
          onBlurActions: [{ handler: 'validateDependents' }],
          onFocusActions: [{ handler: 'scrollToField' }],
        },
      } as FieldDefinition,
    ]);

    expect(migrated.actions?.onChange?.[0].type).toBe('log');
    expect(migrated.actions?.onBlur?.[0].type).toBe('validateDependents');
    expect(migrated.actions?.onFocus?.[0].type).toBe('scrollToField');
  });

  it('recurses into containers', () => {
    const [container] = migrateLegacyActions([
      {
        id: 'box',
        type: 'container',
        children: [
          {
            id: 'inner',
            type: 'text',
            props: { onChangeActions: [{ handler: 'log' }] },
          },
        ],
      } as FieldDefinition,
    ]);

    expect(container.children?.[0].actions?.onChange?.[0].type).toBe('log');
  });

  it('leaves fields without legacy actions untouched by identity', () => {
    const fields: FieldDefinition[] = [{ id: 'a', type: 'text', props: { label: 'X' } }];
    const migrated = migrateLegacyActions(fields);
    // Same reference: no needless re-render or history churn.
    expect(migrated[0]).toBe(fields[0]);
  });

  it('does not clobber actions already on the canonical key', () => {
    const [migrated] = migrateLegacyActions([
      {
        id: 'a',
        type: 'text',
        actions: { onBlur: [{ type: 'log' }] },
        props: { onChangeActions: [{ handler: 'reset' }] },
      } as FieldDefinition,
    ]);

    expect(migrated.actions?.onBlur?.[0].type).toBe('log');
    expect(migrated.actions?.onChange?.[0].type).toBe('reset');
  });
});
