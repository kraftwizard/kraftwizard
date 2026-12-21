import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import {
  KraftForm,
  KraftFormProvider,
  FormRenderer,
  RenderModeProvider,
  useFormStore,
  registerValidator,
  type FormSchema,
  type FormStoreInstance,
} from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Multi-step wizard state.
 *
 * The step indicator and tablist semantics were already right; what was
 * missing was that the wizard did not participate in form state. Next advanced
 * unconditionally past invalid fields, Finish did nothing at all, and the step
 * index was submitted as if it were data.
 */

beforeAll(() => registerAllComponents());

function wizardSchema(props: Record<string, unknown> = {}): FormSchema {
  return {
    id: 'wizard-test',
    version: '1.0.0',
    settings: {},
    fields: [
      {
        id: 'w',
        name: 'signup',
        type: 'wizard',
        props: { label: 'Sign up', ...props },
        children: [
          {
            id: 's1',
            type: 'wizardStep',
            props: { label: 'Account' },
            children: [
              {
                id: 'f1',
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
            children: [{ id: 'f2', name: 'nickname', type: 'text', props: { label: 'Nickname' } }],
          },
        ],
      },
    ],
  };
}

const next = () => screen.getByRole('button', { name: /next|finish/i });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('step gating', () => {
  it('refuses to advance past an invalid step', async () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);

    expect(screen.getByLabelText('Email')).toBeTruthy();
    fireEvent.click(next());

    // Still on step one, and the reason is now visible — before, the button
    // simply advanced and the invalid value went unnoticed.
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Email is required'));
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.queryByLabelText('Nickname')).toBeNull();
  });

  it('advances once the step is valid', async () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);

    type('Email', 'ada@example.com');
    fireEvent.click(next());

    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
  });

  it('honours validateOnStep: false', async () => {
    cleanup();
    render(<KraftForm schema={wizardSchema({ validateOnStep: false })} />);

    fireEvent.click(next());
    // Progressive disclosure over optional fields must not be blocked.
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
  });

  it('goes back without validating', async () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);

    type('Email', 'ada@example.com');
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /previous/i }));
    await waitFor(() => expect(screen.getByLabelText('Email')).toBeTruthy());
  });
});

describe('finishing', () => {
  it('Finish submits the form', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(<KraftForm schema={wizardSchema()} handlers={{ onSubmit }} />);

    type('Email', 'ada@example.com');
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());

    type('Nickname', 'ada');
    await waitFor(() =>
      expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('ada')
    );
    // Previously this called handleNext, which no-ops on the last step, so the
    // button was decorative.
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('reports a failing onSubmit through onError only, not as an unhandled rejection (CORE-18)', async () => {
    cleanup();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const onError = vi.fn();
      render(
        <KraftForm
          schema={wizardSchema({ allowSkip: true })}
          initialValues={{ email: 'ada@example.com' }}
          handlers={{ onSubmit: () => Promise.reject(new Error('500 from API')), onError }}
        />
      );
      fireEvent.click(screen.getAllByRole('tab')[1]);
      await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
      fireEvent.click(screen.getByRole('button', { name: /finish/i }));

      await waitFor(() => expect(onError).toHaveBeenCalledWith({ _form: '500 from API' }));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unhandled).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('does not put the step index in the payload', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(<KraftForm schema={wizardSchema()} handlers={{ onSubmit }} />);

    type('Email', 'ada@example.com');
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    type('Nickname', 'ada');
    await waitFor(() =>
      expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('ada')
    );
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    // `{ email, nickname }` — not `{ email, nickname, signup: 1 }`.
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'ada@example.com', nickname: 'ada' });
  });
});

describe('accessibility', () => {
  it('exposes the steps as a tablist with the active step selected', () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-current')).toBe('step');
    expect(screen.getByRole('tabpanel')).toBeTruthy();
  });

  it('disables an unreached step unless skipping is allowed', () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);
    expect((screen.getAllByRole('tab')[1] as HTMLButtonElement).disabled).toBe(true);

    cleanup();
    render(<KraftForm schema={wizardSchema({ allowSkip: true })} />);
    expect((screen.getAllByRole('tab')[1] as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('steps hidden by conditions (LAY-03)', () => {
  // Probe W1: for a personal account the indicator still listed "2 Business",
  // and Next landed on a blank step. With a required field inside it, Next and
  // Finish were blocked for good.
  const onlyFor = (value: string) => [
    {
      when: { field: 'accountType', operator: 'equals' as const, value },
      then: { action: 'show' as const },
      else: { action: 'hide' as const },
    },
  ];

  function conditionalWizard(extra: Record<string, unknown> = {}): FormSchema {
    return {
      id: 'conditional-wizard',
      version: '1.0.0',
      settings: {},
      fields: [
        {
          id: 'w',
          name: 'signup',
          type: 'wizard',
          props: { label: 'Sign up', ...extra },
          children: [
            {
              id: 'personal',
              type: 'wizardStep',
              props: { label: 'Personal' },
              children: [
                { id: 'type', name: 'accountType', type: 'text', props: { label: 'Account type' } },
              ],
            },
            {
              id: 'business',
              type: 'wizardStep',
              props: { label: 'Business' },
              conditions: onlyFor('business'),
              children: [
                { id: 'company', name: 'company', type: 'text', props: { label: 'Company', required: true } },
              ],
            },
            {
              id: 'confirm',
              type: 'wizardStep',
              props: { label: 'Confirm' },
              children: [{ id: 'notes', name: 'notes', type: 'text', props: { label: 'Notes' } }],
            },
          ],
        },
      ],
    };
  }

  const stepNames = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

  it('does not list a hidden step, and numbers the rest in order', () => {
    cleanup();
    render(<KraftForm schema={conditionalWizard()} initialValues={{ accountType: 'personal' }} />);
    expect(stepNames()).toEqual(['1Personal', '2Confirm']);
  });

  it('skips a hidden step on Next and Previous', async () => {
    cleanup();
    render(<KraftForm schema={conditionalWizard()} initialValues={{ accountType: 'personal' }} />);

    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Notes')).toBeTruthy());
    expect(screen.queryByLabelText('Company')).toBeNull();
    expect(screen.getByRole('button', { name: /finish/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /previous/i }));
    await waitFor(() => expect(screen.getByLabelText('Account type')).toBeTruthy());
  });

  it('finishes a form whose hidden step holds a required field', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(
      <KraftForm schema={conditionalWizard()} initialValues={{ accountType: 'personal' }} handlers={{ onSubmit }} />
    );

    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Notes')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
  });

  it('shows the step again once its condition holds', async () => {
    cleanup();
    render(<KraftForm schema={conditionalWizard()} initialValues={{ accountType: 'personal' }} />);
    type('Account type', 'business');

    await waitFor(() => expect(stepNames()).toEqual(['1Personal', '2Business', '3Confirm']));
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText(/Company/)).toBeTruthy());
  });

  it('leaves a step the user is on when a condition hides it, for the next one shown', async () => {
    cleanup();
    let store: FormStoreInstance | undefined;
    function GrabStore() {
      store = useFormStore();
      return null;
    }
    render(
      <KraftFormProvider schema={conditionalWizard()} initialValues={{ accountType: 'business' }}>
        <FormRenderer />
        <GrabStore />
      </KraftFormProvider>
    );
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText(/Company/)).toBeTruthy());

    // The host (or an action) changes the answer the step depends on.
    act(() => store!.getState().setValue('accountType', 'personal'));

    await waitFor(() => expect(screen.getByLabelText('Notes')).toBeTruthy());
    // Personal is completed (a tick, not a number, and said so); Confirm is step 2.
    expect(stepNames()).toEqual(['Personal, completed', '2Confirm']);
  });

  it('names a step by the label a condition sets', () => {
    cleanup();
    const schema = conditionalWizard();
    schema.fields[0].children![2].conditions = [
      {
        when: { field: 'accountType', operator: 'equals', value: 'personal' },
        then: { action: 'setProps', props: { label: 'Review' } },
      },
    ];
    render(<KraftForm schema={schema} initialValues={{ accountType: 'personal' }} />);
    expect(stepNames()).toEqual(['1Personal', '2Review']);
  });

  it('still shows every step in the designer', () => {
    cleanup();
    render(
      <KraftFormProvider schema={conditionalWizard()} initialValues={{ accountType: 'personal' }}>
        <RenderModeProvider mode="design">
          <FormRenderer asForm={false} />
        </RenderModeProvider>
      </KraftFormProvider>
    );
    expect(stepNames()).toEqual(['1Personal', '2Business', '3Confirm']);
  });
});

describe('computed fields on steps not on screen (CORE-13)', () => {
  it('submits a total that depends on a later step', async () => {
    cleanup();
    const onSubmit = vi.fn();
    const schema: FormSchema = {
      id: 'quote',
      version: '1.0.0',
      settings: {},
      fields: [
        {
          id: 'w',
          name: 'quoteWizard',
          type: 'wizard',
          props: { label: 'Quote', allowSkip: true },
          children: [
            {
              id: 's1',
              type: 'wizardStep',
              props: { label: 'Summary' },
              children: [
                {
                  id: 'total',
                  name: 'total',
                  type: 'number',
                  props: { label: 'Total', readOnly: true },
                  computed: {
                    expression: (({ values }: { values: Record<string, unknown> }) =>
                      Number(values.qty ?? 0) * 25) as unknown as string,
                    dependencies: ['qty'],
                  },
                },
              ],
            },
            {
              id: 's2',
              type: 'wizardStep',
              props: { label: 'Quantity' },
              children: [{ id: 'qty', name: 'qty', type: 'number', props: { label: 'Quantity' } }],
            },
          ],
        },
      ],
    };
    render(<KraftForm schema={schema} handlers={{ onSubmit }} />);

    fireEvent.click(screen.getAllByRole('tab')[1]);
    fireEvent.change(await screen.findByLabelText('Quantity'), { target: { value: '4' } });
    // The Summary step, where the total lives, is not mounted now.
    expect(screen.queryByLabelText('Total')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ qty: 4, total: 100 }));
  });
});

describe('the wizard by keyboard and screen reader (LAY-12)', () => {
  const syncFrames = () =>
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });

  it('moves focus with the arrow keys, Home and End', () => {
    // The arrows changed the selected step and left focus on the old one.
    cleanup();
    render(<KraftForm schema={wizardSchema({ allowSkip: true })} />);
    const [account, profile] = screen.getAllByRole('tab');
    act(() => account.focus());
    fireEvent.keyDown(account, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(profile);
    fireEvent.keyDown(profile, { key: 'Home' });
    expect(document.activeElement).toBe(account);
    fireEvent.keyDown(account, { key: 'End' });
    expect(document.activeElement).toBe(profile);
  });

  it('follows reading order right to left', () => {
    cleanup();
    render(<KraftForm schema={{ ...wizardSchema({ allowSkip: true }), settings: { direction: 'rtl' } }} />);
    const [account, profile] = screen.getAllByRole('tab');
    act(() => account.focus());
    fireEvent.keyDown(account, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(profile);
  });

  it('takes focus to the new step after Next, and says which it is', async () => {
    cleanup();
    render(<KraftForm schema={wizardSchema()} />);
    type('Email', 'ada@example.com');
    await act(async () => {
      fireEvent.click(next());
    });
    const panel = screen.getByRole('tabpanel');
    expect(document.activeElement).toBe(panel);
    expect(screen.getByRole('tabpanel', { name: /Profile/ })).toBe(panel);
    // The step done is said to be done.
    expect(screen.getByRole('tab', { name: 'Account, completed' })).toBeTruthy();
  });

  it('focuses the field that blocks Next', async () => {
    // A blocked Next focused nothing.
    cleanup();
    syncFrames();
    render(<KraftForm schema={wizardSchema()} />);
    await act(async () => {
      fireEvent.click(next());
    });
    expect(document.activeElement).toBe(screen.getByLabelText('Email'));
    vi.restoreAllMocks();
  });
});

describe('Finish and Next (LAY-17)', () => {
  it('Finish submits through the form, as a submit button would', async () => {
    cleanup();
    // It called the store's submit, skipping the renderer's own handling.
    const onNativeSubmit = vi.fn();
    render(
      <KraftFormProvider schema={wizardSchema({ allowSkip: true })} initialValues={{ email: 'ada@example.com' }}>
        <FormRenderer onSubmit={onNativeSubmit} />
      </KraftFormProvider>
    );
    fireEvent.click(screen.getAllByRole('tab')[1]);
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /finish/i }));
    await waitFor(() => expect(onNativeSubmit).toHaveBeenCalledTimes(1));
  });

  it('validates a step once per click', async () => {
    cleanup();
    // setTouched validated, then the gate validated again: a server check ran twice.
    const check = vi.fn(async (value: unknown) => (value ? undefined : 'Needed'));
    registerValidator('countedLay17', check);
    const schema = wizardSchema();
    schema.fields[0].children![0].children![0].validation = [{ type: 'custom', validator: 'countedLay17' }];
    render(<KraftForm schema={schema} />);
    type('Email', 'ada@example.com');
    await waitFor(() => expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('ada@example.com'));
    check.mockClear();
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    expect(check).toHaveBeenCalledTimes(1);
  });
});

describe('Enter in a step (LAY-18)', () => {
  it('goes to the next step instead of submitting the form', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(<KraftForm schema={wizardSchema()} handlers={{ onSubmit }} />);
    type('Email', 'ada@example.com');
    fireEvent.keyDown(screen.getByLabelText('Email'), { key: 'Enter' });
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('stops at the step gate', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(<KraftForm schema={wizardSchema()} handlers={{ onSubmit }} />);
    const email = screen.getByLabelText('Email');
    const submitted = vi.fn();
    email.closest('form')!.addEventListener('submit', submitted);
    fireEvent.keyDown(email, { key: 'Enter' });
    await waitFor(() => expect(screen.getByText('Email is required')).toBeTruthy());
    expect(screen.queryByLabelText('Nickname')).toBeNull();
    expect(submitted).not.toHaveBeenCalled();
  });

  it('finishes from the last step', async () => {
    cleanup();
    const onSubmit = vi.fn();
    render(<KraftForm schema={wizardSchema({ allowSkip: true })} initialValues={{ email: 'ada@example.com' }} handlers={{ onSubmit }} />);
    fireEvent.click(screen.getAllByRole('tab')[1]);
    await waitFor(() => expect(screen.getByLabelText('Nickname')).toBeTruthy());
    fireEvent.keyDown(screen.getByLabelText('Nickname'), { key: 'Enter' });
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});
