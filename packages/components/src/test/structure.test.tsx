import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import {
  KraftForm,
  KraftFormProvider,
  FormRenderer,
  RenderModeProvider,
  type FormSchema,
} from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Containers and display fields whose runtime behaviour the builder audit
 * found broken: each rendered something in the designer and something else
 * (or nothing) in the finished form.
 */

beforeAll(() => registerAllComponents());
afterEach(cleanup);

/** Forms have no implicit submit button; each test schema gets one. */
const schemaOf = (fields: FormSchema['fields']): FormSchema => ({
  id: 'structure-test',
  version: '1.0.0',
  settings: {},
  fields: [
    ...fields,
    { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } },
  ],
});

const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Submit' }));

describe('tabs', () => {
  const tabs = schemaOf([
    {
      id: 'tabs',
      type: 'tabs',
      children: [
        {
          id: 't1',
          type: 'tab',
          props: { label: 'Contact' },
          children: [{ id: 'email', name: 'email', type: 'text', props: { label: 'Email' } }],
        },
        {
          id: 't2',
          type: 'tab',
          props: { label: 'Billing' },
          children: [{ id: 'vat', name: 'vat', type: 'text', props: { label: 'VAT number' } }],
        },
      ],
    },
  ]);

  it('renders each tab’s fields, not an empty panel', () => {
    // Tab content was read from `props.children`, which a tab never has, so
    // every panel rendered empty.
    render(<KraftForm schema={tabs} />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
  });

  it('opens on `defaultTab`, given as a position', () => {
    // The designer stores an index; it was compared against tab ids, so it
    // never matched and the first tab always opened.
    const schema = structuredClone(tabs);
    schema.fields[0].props = { defaultTab: 1 };
    render(<KraftForm schema={schema} />);
    expect(screen.getByRole('tab', { name: 'Billing' }).getAttribute('aria-selected')).toBe('true');
  });

  it('keeps inactive tabs mounted, so their values still submit', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={tabs} handlers={{ onSubmit }} />);

    // Present but hidden until selected.
    const vat = screen.getByLabelText('VAT number');
    expect(vat.closest('[role="tabpanel"]')!.getAttribute('data-state')).toBe('inactive');

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.co' } });
    fireEvent.change(vat, { target: { value: 'GB123' } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ email: 'a@b.co', vat: 'GB123' });
  });
});

describe('tabs hidden by conditions (LAY-03)', () => {
  // A hidden tab stayed in the strip and opened onto an empty panel.
  const conditionalTabs = (billingProps: Record<string, unknown> = {}) =>
    schemaOf([
      { id: 'type', name: 'accountType', type: 'text', props: { label: 'Account type' } },
      {
        id: 'tabs',
        type: 'tabs',
        props: { defaultTab: 1 },
        children: [
          {
            id: 't1',
            type: 'tab',
            props: { label: 'Contact' },
            children: [{ id: 'email', name: 'email', type: 'text', props: { label: 'Email' } }],
          },
          {
            id: 't2',
            type: 'tab',
            props: { label: 'Billing', ...billingProps },
            conditions: [
              {
                when: { field: 'accountType', operator: 'equals', value: 'business' },
                then: { action: 'show' },
                else: { action: 'hide' },
              },
            ],
            children: [{ id: 'vat', name: 'vat', type: 'text', props: { label: 'VAT number' } }],
          },
        ],
      },
    ]);

  it('lists only the tabs that are shown, and opens a shown one', () => {
    // `defaultTab: 1` names the hidden Billing tab.
    render(<KraftForm schema={conditionalTabs()} initialValues={{ accountType: 'personal' }} />);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Contact']);
    expect(screen.getByRole('tab', { name: 'Contact' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Email')).toBeVisible();
  });

  it('lists the tab once its condition holds', async () => {
    render(<KraftForm schema={conditionalTabs()} initialValues={{ accountType: 'personal' }} />);
    fireEvent.change(screen.getByLabelText('Account type'), { target: { value: 'business' } });
    await waitFor(() =>
      expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Contact', 'Billing'])
    );
  });

  it('names a tab by the label a condition sets', () => {
    const schema = conditionalTabs();
    schema.fields[1].children![0].conditions = [
      {
        when: { field: 'accountType', operator: 'equals', value: 'personal' },
        then: { action: 'setProps', props: { label: 'You' } },
      },
    ];
    render(<KraftForm schema={schema} initialValues={{ accountType: 'personal' }} />);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['You']);
  });
});

describe('alert', () => {
  it('shows the label as a title above the content', () => {
    // It rendered `label || content`, so an alert with both lost its body.
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'a', type: 'alert', props: { label: 'Heads up', content: 'Totals exclude VAT.' } },
        ])}
      />
    );
    expect(container.querySelector('.kwf-alert-title')!.textContent).toBe('Heads up');
    expect(container.querySelector('.kwf-alert-body')!.textContent).toBe('Totals exclude VAT.');
  });

  it('shows a lone label as the body, with no title', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([{ id: 'a', type: 'alert', props: { label: 'Saved', content: '' } }])}
      />
    );
    expect(container.querySelector('.kwf-alert-title')).toBeNull();
    expect(container.querySelector('.kwf-alert-body')!.textContent).toBe('Saved');
  });
});

describe('html without a sanitizer', () => {
  it('shows the text, neither markup nor raw tags', () => {
    const { container } = render(
      <KraftForm
        schema={schemaOf([
          { id: 'h', type: 'html', props: { label: '', content: '<p>Hello <b>there</b></p>' } },
        ])}
      />
    );
    const content = container.querySelector('.kwf-html-content')!;
    expect(content.textContent).toBe('Hello there');
    expect(content.querySelector('b')).toBeNull();
  });
});

describe('repeater', () => {
  const repeater = (props: Record<string, unknown> = {}) =>
    schemaOf([
      {
        id: 'r',
        name: 'lines',
        type: 'repeater',
        props: { label: 'Lines', itemLabel: 'Line', minItems: 1, ...props },
        children: [
          { id: 'sku', name: 'sku', type: 'text', props: { label: 'SKU' } },
          { id: 'qty', name: 'qty', type: 'number', props: { label: 'Qty' } },
        ],
      },
    ]);

  it('repeats the fields placed inside it', () => {
    // The template was read only from `props.fields`, which no editor could
    // set, so a repeater built in the designer held nothing.
    render(<KraftForm schema={repeater()} />);
    expect(screen.getAllByLabelText('SKU')).toHaveLength(1);
    // Rendered through the registry: a number field is a number input.
    expect((screen.getByLabelText('Qty') as HTMLInputElement).type).toBe('number');
  });

  it('opens with `minItems` items', () => {
    render(<KraftForm schema={repeater({ minItems: 2 })} />);
    expect(screen.getAllByLabelText('SKU')).toHaveLength(2);
  });

  it('keys item values by each template field’s name', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={repeater()} handlers={{ onSubmit }} />);

    fireEvent.change(screen.getByLabelText('SKU'), { target: { value: 'A-1' } });
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    fireEvent.change(screen.getAllByLabelText('SKU')[1], { target: { value: 'B-2' } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    const values = onSubmit.mock.calls[0][0];
    expect(values.lines).toEqual([
      { sku: 'A-1', qty: null },
      { sku: 'B-2', qty: null },
    ]);
    // Template fields are not form fields of their own.
    expect(values).not.toHaveProperty('sku');
  });

  it('gives each item’s controls their own ids', () => {
    render(<KraftForm schema={repeater({ minItems: 2 })} />);
    const [first, second] = screen.getAllByLabelText('SKU');
    expect(first.id).not.toBe(second.id);
  });

  it('fails `required` while every item is blank', async () => {
    // Seeding `minItems` means an untouched repeater is `[{…blank}]`, not `[]`.
    const onSubmit = vi.fn();
    const schema = repeater();
    schema.fields[0].validation = [{ type: 'required', message: 'Add at least one line' }];
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);

    submit();
    await waitFor(() => expect(screen.getByText('Add at least one line')).toBeTruthy());

    fireEvent.change(screen.getByLabelText('SKU'), { target: { value: 'A-1' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });
});

describe('repeater item validation', () => {
  // Template fields keep their own rules, once per item. They used to be
  // ignored at submit: a required SKU could be left blank on every line.
  const invoice = (template: FormSchema['fields'], props: Record<string, unknown> = {}) =>
    schemaOf([
      {
        id: 'r',
        name: 'lines',
        type: 'repeater',
        props: { label: 'Lines', itemLabel: 'Line', minItems: 2, ...props },
        children: template,
      },
    ]);
  const sku = {
    id: 'sku',
    name: 'sku',
    type: 'text',
    props: { label: 'SKU' },
    validation: [{ type: 'required' as const, message: 'SKU is required' }],
  };
  const skus = () => screen.getAllByLabelText('SKU') as HTMLInputElement[];
  const errorFor = (input: HTMLElement) =>
    input.closest('.kwf-repeater-item')!.querySelector('.kwf-error-message, [role="alert"]')
      ?.textContent ?? null;

  it('blocks submit and shows the error under each blank item', async () => {
    const onSubmit = vi.fn();
    render(<KraftForm schema={invoice([sku])} handlers={{ onSubmit }} />);

    fireEvent.change(skus()[0], { target: { value: 'A-1' } });
    submit();

    await waitFor(() => expect(errorFor(skus()[1])).toBe('SKU is required'));
    expect(errorFor(skus()[0])).toBeNull();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(skus()[1], { target: { value: 'B-2' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].lines).toEqual([{ sku: 'A-1' }, { sku: 'B-2' }]);
  });

  it('shows an item’s error on blur, for that item only', async () => {
    render(<KraftForm schema={invoice([sku])} />);

    fireEvent.blur(skus()[0]);

    await waitFor(() => expect(errorFor(skus()[0])).toBe('SKU is required'));
    expect(errorFor(skus()[1])).toBeNull();
  });

  it('keeps an error with its item when an earlier item is removed', async () => {
    render(<KraftForm schema={invoice([sku], { minItems: 0 })} />);
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));

    fireEvent.change(skus()[0], { target: { value: 'A-1' } });
    fireEvent.blur(skus()[1]);
    await waitFor(() => expect(errorFor(skus()[1])).toBe('SKU is required'));

    fireEvent.click(screen.getByRole('button', { name: 'Remove Line 1' }));

    // The blank line is now first, and still flagged.
    await waitFor(() => expect(skus()).toHaveLength(1));
    expect(skus()[0].value).toBe('');
    expect(errorFor(skus()[0])).toBe('SKU is required');
  });

  it('keeps an error with its item when items are reordered', async () => {
    render(<KraftForm schema={invoice([sku])} />);
    fireEvent.change(skus()[1], { target: { value: 'B-2' } });
    fireEvent.blur(skus()[0]);
    await waitFor(() => expect(errorFor(skus()[0])).toBe('SKU is required'));

    fireEvent.click(screen.getByRole('button', { name: 'Move Line 1 down' }));

    await waitFor(() => expect(skus()[1].value).toBe(''));
    expect(errorFor(skus()[1])).toBe('SKU is required');
    expect(errorFor(skus()[0])).toBeNull();
  });

  it('applies conditions per item, against that item’s fields', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={invoice([
          { id: 'kind', name: 'kind', type: 'text', props: { label: 'Kind' } },
          {
            id: 'serial',
            name: 'serial',
            type: 'text',
            props: { label: 'Serial', required: true },
            conditions: [
              {
                when: { field: 'kind', operator: 'equals', value: 'hardware' },
                then: { action: 'show' },
                else: { action: 'hide' },
              },
            ],
          },
        ])}
        handlers={{ onSubmit }}
      />
    );

    const kinds = screen.getAllByLabelText('Kind');
    fireEvent.change(kinds[1], { target: { value: 'hardware' } });

    // Only the hardware line asks for a serial number…
    await waitFor(() => expect(screen.getAllByLabelText(/Serial/)).toHaveLength(1));
    submit();
    // …and only it blocks the submit.
    await waitFor(() => expect(screen.getByText('This field is required')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Serial/), { target: { value: 'SN-9' } });
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('renders and validates fields grouped in a panel inside the template', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={invoice(
          [{ id: 'grp', type: 'panel', props: { label: 'Details' }, children: [sku] }],
          { minItems: 1 }
        )}
        handlers={{ onSubmit }}
      />
    );

    expect(skus()).toHaveLength(1);
    submit();
    await waitFor(() => expect(errorFor(skus()[0])).toBe('SKU is required'));
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('required toggles', () => {
  it.each(['checkbox', 'switch'])('an unticked required %s blocks submit', async type => {
    // `false` counted as a value, so no required consent box was enforced.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([
          {
            id: 'c',
            name: 'agree',
            type,
            props: { label: 'I agree' },
            validation: [{ type: 'required', message: 'You must agree' }],
          },
        ])}
        handlers={{ onSubmit }}
      />
    );

    submit();
    await waitFor(() => expect(screen.getByText('You must agree')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole(type === 'switch' ? 'switch' : 'checkbox'));
    submit();
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].agree).toBe(true);
  });
});

describe('number', () => {
  it('submits `null`, not 0, once cleared', async () => {
    // Clearing stored 0, so "no quantity" and "zero" were indistinguishable
    // and a required number could never be emptied.
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={schemaOf([{ id: 'n', name: 'qty', type: 'number', props: { label: 'Qty' } }])}
        initialValues={{ qty: 5 }}
        handlers={{ onSubmit }}
      />
    );

    fireEvent.change(screen.getByLabelText('Qty'), { target: { value: '' } });
    submit();

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].qty).toBeNull();
  });
});

describe('wizard in the designer', () => {
  const wizard = schemaOf([
    {
      id: 'w',
      name: 'signup',
      type: 'wizard',
      children: [
        {
          id: 's1',
          type: 'wizardStep',
          props: { label: 'Account' },
          children: [
            {
              id: 'email',
              name: 'email',
              type: 'text',
              props: { label: 'Email' },
              validation: [{ type: 'required', message: 'Email is required' }],
            },
          ],
        },
        {
          id: 's2',
          type: 'wizardStep',
          props: { label: 'Profile' },
          children: [{ id: 'nick', name: 'nick', type: 'text', props: { label: 'Nickname' } }],
        },
      ],
    },
  ]);

  const renderDesign = () =>
    render(
      <KraftFormProvider schema={wizard}>
        <RenderModeProvider mode="design">
          <FormRenderer asForm={false} />
        </RenderModeProvider>
      </KraftFormProvider>
    );

  it('lets the author open any step', () => {
    // Later steps were unreachable in the designer — gated on validating
    // fields the author has no reason to fill in — so they could not be edited.
    renderDesign();
    const profile = screen.getByRole('tab', { name: /profile/i });
    expect((profile as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(profile);
    expect(screen.getByLabelText('Nickname')).toBeTruthy();
  });

  it('moves on with Next without validating the step', async () => {
    renderDesign();
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    expect(screen.queryByText('Email is required')).toBeNull();
  });
});
