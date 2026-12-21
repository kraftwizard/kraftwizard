// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';
import { KraftFormProvider } from '../context/KraftFormContext';
import { componentRegistry } from '../registry/componentRegistry';
import type { FieldDefinition, FormSchema } from '../types';
import { useFieldA11y, getFieldGroupA11y } from '../a11y/useFieldA11y';
import { useChildConditions } from './useChildConditions';
import { useDescendantHasError } from './useDescendantHasError';
import { useKraftForm, useFormValue, useFormValues, useFormValid, useFormDirty, useFormSubmitting } from './useKraftForm';
import { useRemoteOptions } from './useRemoteOptions';

/**
 * Core's public hooks, tested where they live (QA-02). They were exercised
 * only through the components package, so core's coverage showed them at
 * 0–10 % — and a broken one would not fail core's own suite.
 */

afterEach(cleanup);

componentRegistry.register({ type: 'hookText', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });
componentRegistry.register({ type: 'hookBox', component: (() => null) as never, label: 'Box', category: 'structure', isInput: false, isContainer: true });

const schemaOf = (fields: FieldDefinition[]): FormSchema => ({ id: 'h', version: '1', fields });

/** Render `probe` inside a form of `fields`, and return the form's store handle. */
function inForm(fields: FieldDefinition[], probe: () => React.ReactNode, extra: Partial<React.ComponentProps<typeof KraftFormProvider>> = {}) {
  const Probe = () => <>{probe()}</>;
  return render(
    <KraftFormProvider schema={schemaOf(fields)} idPrefix="" {...extra}>
      <Probe />
    </KraftFormProvider>
  );
}

describe('useFieldA11y', () => {
  it('ties the label, error, helper and tip to the control, and marks state only when true', () => {
    let a11y!: ReturnType<typeof useFieldA11y>;
    inForm([], () => {
      a11y = useFieldA11y({ id: 'email' }, { error: 'Required', helperText: 'Work address', tip: 'Shown to the team', required: true });
      return null;
    });
    expect(a11y.labelProps.htmlFor).toBe('email');
    expect(a11y.inputProps).toMatchObject({
      id: 'email',
      'aria-invalid': true,
      'aria-required': true,
      'aria-errormessage': 'email-error',
      'aria-describedby': 'email-error email-helper email-tip',
    });

    let calm!: ReturnType<typeof useFieldA11y>;
    inForm([], () => {
      calm = useFieldA11y({ id: 'name' });
      return null;
    });
    expect(calm.inputProps['aria-invalid']).toBeUndefined();
    expect(calm.inputProps['aria-required']).toBeUndefined();
    expect(calm.inputProps['aria-describedby']).toBeUndefined();
  });

  it('describes a group by its legend and error', () => {
    let a11y!: ReturnType<typeof useFieldA11y>;
    inForm([], () => {
      a11y = useFieldA11y({ id: 'opts' });
      return null;
    });
    const group = getFieldGroupA11y(a11y, { error: 'Pick one', labelledBy: 'opts-label' });
    expect(group).toMatchObject({ role: 'group', 'aria-labelledby': 'opts-label', 'aria-invalid': true, 'aria-errormessage': 'opts-error' });
  });
});

describe('useChildConditions', () => {
  it('evaluates each child as the renderer would', () => {
    const children: FieldDefinition[] = [
      { id: 'a', name: 'a', type: 'hookText', conditions: [{ when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' }, else: { action: 'hide' } }] },
      { id: 'b', name: 'b', type: 'hookText' },
    ];
    let result: ReturnType<typeof useChildConditions> = [];
    inForm([{ id: 'plan', name: 'plan', type: 'hookText' }, ...children], () => {
      result = useChildConditions(children);
      return null;
    });
    expect(result.map((r) => r.visible)).toEqual([false, true]);
  });
});

describe('useDescendantHasError', () => {
  it('finds the child whose subtree holds an error once a submit has been tried', async () => {
    const box: FieldDefinition = {
      id: 'box',
      type: 'hookBox',
      children: [
        { id: 'x', name: 'x', type: 'hookText' },
        { id: 'y', name: 'y', type: 'hookText', validation: [{ type: 'required' }] },
      ],
    };
    let state!: ReturnType<typeof useDescendantHasError>;
    let form!: ReturnType<typeof useKraftForm>;
    inForm([box], () => {
      state = useDescendantHasError(box);
      form = useKraftForm();
      return null;
    });
    expect(state.hasError).toBe(false);
    await act(async () => {
      await form.submit().catch(() => {});
    });
    expect(state).toMatchObject({ hasError: true, firstErrorChild: 1, childHasError: [false, true] });
  });
});

describe('useKraftForm and its selectors', () => {
  it('read and change the form', async () => {
    const seen: Record<string, unknown> = {};
    let form!: ReturnType<typeof useKraftForm>;
    inForm([{ id: 'n', name: 'name', type: 'hookText', validation: [{ type: 'required' }] }], () => {
      form = useKraftForm();
      seen.value = useFormValue('name');
      seen.values = useFormValues();
      seen.valid = useFormValid();
      seen.dirty = useFormDirty();
      seen.submitting = useFormSubmitting();
      return null;
    });
    expect(seen).toMatchObject({ value: '', dirty: false, submitting: false });
    act(() => form.setValue('name', 'Ada'));
    expect(seen).toMatchObject({ value: 'Ada', values: { name: 'Ada' }, dirty: true });
    expect(await act(() => form.validateForm())).toBe(true);
    expect(seen.valid).toBe(true);
  });
});

describe('useRemoteOptions', () => {
  it('loads options through the form’s fetch policy and maps them', async () => {
    const fetcher = vi.fn(async () => ({ data: [{ code: 'fr', name: 'France' }] }));
    let options: ReturnType<typeof useRemoteOptions>['options'] = [];
    const Probe = () => {
      options = useRemoteOptions([], '/api/countries', { itemsPath: 'data', valueField: 'code', labelField: 'name' }).options;
      return <span>{options.map((o) => o.label).join(',')}</span>;
    };
    render(
      <KraftFormProvider schema={schemaOf([])} fetcher={fetcher}>
        <Probe />
      </KraftFormProvider>
    );
    await waitFor(() => expect(screen.getByText('France')).toBeTruthy());
    expect(options).toEqual([{ value: 'fr', label: 'France' }]);
  });

  it('returns the static options when there is no URL, and says why a URL is refused', () => {
    let result!: ReturnType<typeof useRemoteOptions>;
    inForm([], () => {
      result = useRemoteOptions(['a'], 'https://tracker.example/o.json');
      return null;
    });
    expect(result.options).toEqual([{ value: 'a', label: 'a' }]);
    expect(result.error).toMatch(/not allowed/);
  });
});
