import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { createRef } from 'react';
import { render, screen, cleanup, act, fireEvent, waitFor } from '@testing-library/react';
import { KraftForm, componentRegistry, type FieldDefinition, type FormHandle, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents, builtInFieldTypes } from '../register';

/**
 * What a form tells its host about a respondent's progress (SaaS needs
 * 21–23): steps moved between, fields entered and left, and unfinished
 * responses. A funnel by step and drop-off by question are built on these;
 * before them the host saw values change and nothing else.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const form = (fields: FieldDefinition[], settings: FormSchema['settings'] = {}): FormSchema => ({ id: 'f', version: '1', settings, fields });

const wizard = (): FieldDefinition => ({
  id: 'w',
  name: 'signup',
  type: 'wizard',
  props: {},
  children: [
    { id: 's1', type: 'wizardStep', props: { label: 'About you' }, children: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }] },
    {
      id: 's2',
      type: 'wizardStep',
      props: { label: 'Company' },
      children: [{ id: 'c', name: 'company', type: 'text', props: { label: 'Company' }, validation: [{ type: 'required' }] }],
    },
  ],
});

describe('onStepChange (need 21)', () => {
  it('reports each move with both steps, and not a value set by code', async () => {
    const onStepChange = vi.fn();
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={form([wizard()])} handlers={{ onStepChange }} formRef={ref} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Next' })));
    expect(onStepChange).toHaveBeenLastCalledWith(
      { wizard: 'signup', index: 0, id: 's1', label: 'About you' },
      { wizard: 'signup', index: 1, id: 's2', label: 'Company' }
    );
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Previous' })));
    expect(onStepChange).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1 }), expect.objectContaining({ index: 0 }));
    expect(onStepChange).toHaveBeenCalledTimes(2);

    act(() => ref.current!.setValues({ signup: 1 }));
    expect(screen.getByLabelText('Company')).toBeTruthy();
    expect(onStepChange).toHaveBeenCalledTimes(2);
  });

  it('reports the jump back to the step holding an error after a failed submit', async () => {
    const onStepChange = vi.fn();
    const fields = wizard();
    // The error is on the first step; the respondent submits from the last.
    fields.children![0].children![0].validation = [{ type: 'required' }];
    fields.props = { validateOnStep: false };
    render(<KraftForm schema={form([fields])} handlers={{ onStepChange }} />);
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Next' })));
    await act(async () => void fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Northwind' } }));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Finish' })));
    await waitFor(() => expect(onStepChange).toHaveBeenLastCalledWith(expect.objectContaining({ index: 1 }), expect.objectContaining({ index: 0 })));
  });
});

describe('onFieldFocus and onFieldBlur (need 22)', () => {
  it('report entering and leaving each field by its key, once each', () => {
    const events: string[] = [];
    render(
      <KraftForm
        schema={form([
          { id: 'e', name: 'email', type: 'email', props: { label: 'Email' } },
          { id: 'p', name: 'plan', type: 'radio', props: { label: 'Plan', options: ['Solo', 'Team'] } },
        ])}
        handlers={{ onFieldFocus: (key) => events.push(`focus ${key}`), onFieldBlur: (key) => events.push(`blur ${key}`) }}
      />
    );
    act(() => screen.getByLabelText('Email').focus());
    act(() => screen.getByLabelText('Solo').focus());
    // Moving between a group's options stays in the field.
    act(() => screen.getByLabelText('Team').focus());
    act(() => screen.getByRole('button', { name: 'Submit' }).focus());
    expect(events).toEqual(['focus email', 'blur email', 'focus plan', 'blur plan']);
  });

  it('keep a field entered while focus is in its popup', async () => {
    const events: string[] = [];
    render(
      <KraftForm
        schema={form([{ id: 's', name: 'size', type: 'select', props: { label: 'Size', options: ['S', 'M'] } }])}
        handlers={{ onFieldFocus: (key) => events.push(`focus ${key}`), onFieldBlur: (key) => events.push(`blur ${key}`) }}
      />
    );
    const size = screen.getByRole('combobox', { name: 'Size' });
    await act(async () => size.focus());
    await act(async () => void fireEvent.keyDown(size, { key: 'ArrowDown' }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(events).toEqual(['focus size']);
  });

  it('name a repeater row’s field by its row', () => {
    const onFieldFocus = vi.fn();
    render(
      <KraftForm
        schema={form([
          { id: 'r', name: 'lines', type: 'repeater', props: { label: 'Lines', minItems: 2 }, children: [{ id: 'k', name: 'sku', type: 'text', props: { label: 'SKU' } }] },
        ])}
        handlers={{ onFieldFocus }}
      />
    );
    act(() => screen.getAllByLabelText('SKU')[1].focus());
    expect(onFieldFocus).toHaveBeenCalledWith('lines.1.sku');
  });

  it('are wired for every input type: each marks its root with its key', () => {
    const missing: string[] = [];
    for (const type of new Set(builtInFieldTypes)) {
      const descriptor = componentRegistry.get(type);
      if (!descriptor || descriptor.isInput === false || descriptor.type !== type) continue;
      const { container, unmount } = render(
        <KraftForm schema={form([{ id: 'x', name: 'probe', type, props: { ...(descriptor.a11yFixture ?? {}) } }])} />
      );
      if (!container.querySelector('[data-kwf-field="probe"]')) missing.push(type);
      unmount();
    }
    expect(missing).toEqual([]);
  });
});

describe('onPartial (need 23, FORM-31)', () => {
  const fields: FieldDefinition[] = [
    { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
    { id: 'pw', name: 'password', type: 'password', props: { label: 'Password' } },
    { id: 'ssn', name: 'ssn', type: 'text', sensitive: true, props: { label: 'SSN' } },
    {
      id: 'v',
      name: 'vat',
      type: 'text',
      props: { label: 'VAT' },
      conditions: [{ when: { field: 'name', operator: 'equals', value: 'business' }, then: { action: 'show' } }],
    },
  ];

  it('reports the values so far once the respondent pauses, without sensitive or hidden fields', async () => {
    const onPartial = vi.fn();
    render(
      <KraftForm
        schema={form(fields, { partialSubmissions: true })}
        initialValues={{ vat: 'GB123' }}
        handlers={{ onPartial }}
        partialDebounceMs={30}
      />
    );
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'hunter2' } });
    fireEvent.change(screen.getByLabelText('SSN'), { target: { value: '078-05-1120' } });
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await waitFor(() => expect(onPartial).toHaveBeenCalledTimes(1));
    expect(onPartial).toHaveBeenCalledWith({ values: { name: 'Ada' }, currentStep: null, furthestStep: null });
  });

  it('keeps a hidden field’s value only when the form submits hidden fields', async () => {
    const onPartial = vi.fn();
    render(
      <KraftForm
        schema={form(fields, { partialSubmissions: true, submitHiddenFields: true })}
        initialValues={{ vat: 'GB123' }}
        handlers={{ onPartial }}
        partialDebounceMs={10}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await waitFor(() => expect(onPartial).toHaveBeenCalled());
    expect(onPartial.mock.calls[0][0].values).toEqual({ name: 'Ada', vat: 'GB123' });
  });

  it('reports nothing unless the form turns it on, and nothing the form changed itself', async () => {
    const onPartial = vi.fn();
    const { unmount } = render(<KraftForm schema={form(fields)} handlers={{ onPartial }} partialDebounceMs={5} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    unmount();
    render(<KraftForm schema={form(fields, { partialSubmissions: true })} initialValues={{ name: 'Loaded' }} handlers={{ onPartial }} partialDebounceMs={5} />);
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(onPartial).not.toHaveBeenCalled();
  });

  it('reports at once when the page is hidden, and the furthest step reached', async () => {
    const onPartial = vi.fn();
    render(<KraftForm schema={form([wizard()], { partialSubmissions: true })} handlers={{ onPartial }} partialDebounceMs={60_000} />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Next' })));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Previous' })));
    expect(onPartial).not.toHaveBeenCalled();
    act(() => void window.dispatchEvent(new Event('pagehide')));
    expect(onPartial).toHaveBeenCalledTimes(1);
    expect(onPartial.mock.calls[0][0]).toMatchObject({
      values: { name: 'Ada' },
      currentStep: { index: 0, id: 's1' },
      furthestStep: { index: 1, id: 's2', label: 'Company' },
    });
  });

  it('stops once the form is submitted', async () => {
    const onPartial = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }], { partialSubmissions: true })}
        handlers={{ onPartial }}
        partialDebounceMs={30}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(onPartial).not.toHaveBeenCalled();
  });
});
