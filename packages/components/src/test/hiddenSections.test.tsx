import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Conditional sections, through the real renderer and the real containers.
 *
 * "Company details", shown only when "I am a business" is ticked, is the
 * headline use of conditional logic. A required field inside it blocked every
 * submit while the section was hidden: the renderer dropped the section, but
 * validation looked only at the field's own conditions — and a field inside a
 * section has none. The error went to a control that was not on screen, so
 * nobody could ever submit the form.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const shownToBusinesses: FieldDefinition['conditions'] = [
  {
    when: { field: 'isBusiness', operator: 'equals', value: true },
    then: { action: 'show' },
    else: { action: 'hide' },
  },
];

const companyName: FieldDefinition = {
  id: 'company-name',
  name: 'companyName',
  type: 'text',
  props: { label: 'Company name', required: true },
};

const email: FieldDefinition = { id: 'email', name: 'email', type: 'text', props: { label: 'Email' } };

const box = (
  id: string,
  type: string,
  children: FieldDefinition[],
  props: Record<string, unknown> = {},
  conditions?: FieldDefinition['conditions']
): FieldDefinition => ({ id, type, props, children, ...(conditions ? { conditions } : {}) });

const schemaWith = (section: FieldDefinition): FormSchema => ({
  id: 'conditional-sections',
  version: '1',
  settings: {},
  fields: [
    { id: 'is-business', name: 'isBusiness', type: 'checkbox', props: { label: 'I am a business' } },
    section,
    { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
  ],
});

async function submit(schema: FormSchema, initialValues?: Record<string, unknown>) {
  const onSubmit = vi.fn();
  const onError = vi.fn();
  render(<KraftForm schema={schema} initialValues={initialValues} handlers={{ onSubmit, onError }} />);
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
  return { onSubmit, onError };
}

const sections: Array<[string, FieldDefinition]> = [
  ['Panel', box('details', 'panel', [companyName], { label: 'Company details' }, shownToBusinesses)],
  ['Card', box('details', 'card', [companyName], { label: 'Company details' }, shownToBusinesses)],
  [
    'Tab',
    box('tabs', 'tabs', [
      box('you', 'tab', [email], { label: 'You' }),
      box('details', 'tab', [companyName], { label: 'Company' }, shownToBusinesses),
    ], { label: 'Profile' }),
  ],
  [
    'Wizard step',
    box('wizard', 'wizard', [
      box('you', 'wizardStep', [email], { label: 'You' }),
      box('details', 'wizardStep', [companyName], { label: 'Company' }, shownToBusinesses),
    ], { label: 'Sign up' }),
  ],
  [
    'Column',
    box('columns', 'columnGroup', [
      box('left', 'column', [email]),
      box('details', 'column', [companyName], {}, shownToBusinesses),
    ], { columns: 2 }),
  ],
  ['Container', box('details', 'container', [companyName], {}, shownToBusinesses)],
  [
    'nested containers',
    box('details', 'card', [
      box('inner', 'panel', [box('columns', 'columnGroup', [box('col', 'column', [companyName])], { columns: 1 })], {
        label: 'Registered office',
      }),
    ], { label: 'Company details' }, shownToBusinesses),
  ],
];

describe('a required field inside a hidden section', () => {
  it.each(sections)('%s: does not block submit while the section is hidden', async (_name, section) => {
    const { onSubmit, onError } = await submit(schemaWith(section));

    // The renderer agrees the field is not on screen…
    expect(screen.queryByLabelText('Company name')).toBeNull();
    // …so it must not be what stops the form.
    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each(sections)('%s: is required again once the section is shown', async (_name, section) => {
    const { onSubmit, onError } = await submit(schemaWith(section), { isBusiness: true });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ companyName: expect.any(String) }));
  });
});
