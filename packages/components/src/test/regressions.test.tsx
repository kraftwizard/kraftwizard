import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import {
  KraftForm,
  KraftFormProvider,
  FormRenderer,
  RenderModeProvider,
  registerFieldType,
  registerValidator,
  type FormSchema,
} from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';
// Spanish and French from the first render, as an app that wants them
// there imports them; without it they load on first use.
import '@kraftwizard/forms-core/locales';

/**
 * One test per defect found in the component review, each reproducing the
 * original failure.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const form = (fields: FormSchema['fields']): FormSchema => ({
  id: 'r',
  version: '1',
  settings: {},
  fields: [...fields, { id: 'submit', type: 'button', props: { label: 'Submit', buttonType: 'submit' } }],
});

async function submitted(schema: FormSchema, initialValues?: Record<string, unknown>, interact?: () => unknown) {
  let values: Record<string, unknown> | null = null;
  let errors: Record<string, string> = {};
  render(
    <KraftForm
      schema={schema}
      initialValues={initialValues}
      handlers={{ onSubmit: (v) => void (values = v), onError: (e) => void (errors = e) }}
    />
  );
  if (interact) await act(async () => void (await interact()));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
  return { values: values as Record<string, unknown> | null, errors };
}

describe('number format', () => {
  it('stores an edited percentage as a fraction, % typed or not', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 'p', name: 'p', type: 'numberFormat', props: { label: 'Rate', format: 'percentage' } }])}
        initialValues={{ p: 0.125 }}
        handlers={{ onSubmit }}
      />
    );
    const input = screen.getByLabelText('Rate') as HTMLInputElement;
    await act(async () => input.focus());
    // Edited as a whole percent…
    expect(input.value).toBe('12.5');
    await act(async () => {
      fireEvent.change(input, { target: { value: '15' } });
      input.blur();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });
    // …stored as a fraction. It used to store 15, i.e. 1500%.
    expect(onSubmit.mock.calls[0][0].p).toBe(0.15);
  });

  it('reads numbers in the field’s locale', async () => {
    const { values } = await submitted(
      form([{ id: 'n', name: 'n', type: 'numberFormat', props: { label: 'Amount', locale: 'de-DE' } }]),
      undefined,
      () => {
        const input = screen.getByLabelText('Amount') as HTMLInputElement;
        input.focus();
        fireEvent.change(input, { target: { value: '1.234,56' } });
      }
    );
    expect(values?.n).toBe(1234.56);
  });
});

describe('number format settings Intl rejects (FLD-01)', () => {
  // Intl.NumberFormat throws for a currency code that is not three letters
  // and for fraction digits out of range, and the fallback retried with the
  // same options. The designer's currency box commits every keystroke, so
  // typing "INR" rendered "I" first and the form unmounted (probe F2); a
  // saved "$" took the published form down the same way.
  const amount = (props: Record<string, unknown>) =>
    form([{ id: 'n', name: 'n', type: 'numberFormat', props: { label: 'Amount', ...props } }]);

  it.each([
    // An unusable currency shows a plain number until the code is complete.
    ['currency "I"', { format: 'currency', currency: 'I' }, '1,234.50'],
    ['currency "IN"', { format: 'currency', currency: 'IN' }, '1,234.50'],
    ['currency "US$"', { format: 'currency', currency: 'US$' }, '1,234.50'],
    ['currency "$"', { format: 'currency', currency: '$' }, '1,234.50'],
    ['currency ""', { format: 'currency', currency: '' }, '1,234.50'],
    ['currency display "bogus"', { format: 'currency', currency: 'INR', currencyDisplay: 'bogus' }, '₹1,234.50'],
    // Out-of-range fraction digits are clamped to what Intl accepts.
    ['decimal places -1', { format: 'decimal', decimalPlaces: -1 }, '1,235'],
    ['decimal places 500', { format: 'decimal', decimalPlaces: 500 }, '1,234.50000000000000000000'],
    ['decimal places "abc"', { format: 'decimal', decimalPlaces: 'abc' }, '1,234.50'],
    ['percentage with decimal places 101', { format: 'percentage', decimalPlaces: 101 }, '123,450%'],
  ])('renders with %s instead of throwing', (_name, props, shown) => {
    render(<KraftForm schema={amount({ locale: 'en-US', ...props })} initialValues={{ n: 1234.5 }} />);
    expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toBe(shown);
  });

  it('formats as currency again once the code is complete', () => {
    render(<KraftForm schema={amount({ format: 'currency', currency: 'inr', locale: 'en-IN' })} initialValues={{ n: 1234.5 }} />);
    expect((screen.getByLabelText('Amount') as HTMLInputElement).value).toBe('₹1,234.50');
  });
});

describe('typed option values', () => {
  const numeric = [
    { value: 1, label: 'One' },
    { value: 2, label: 'Two' },
  ];

  it('radio shows a seeded number and submits a number', async () => {
    const { values } = await submitted(
      form([
        { id: 'r', name: 'r', type: 'radio', props: { label: 'Pick', options: numeric } },
        {
          id: 'x',
          name: 'x',
          type: 'text',
          props: { label: 'Only for one' },
          conditions: [{ when: { field: 'r', operator: 'equals', value: '1' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
      ]),
      { r: 2 },
      () => {
        expect(screen.getByRole('radio', { name: 'Two' }).getAttribute('aria-checked')).toBe('true');
        fireEvent.click(screen.getByRole('radio', { name: 'One' }));
      }
    );
    expect(values?.r).toBe(1);
    // A condition written as text in the designer matches the number.
    expect(screen.getByLabelText('Only for one')).toBeTruthy();
  });

  it('checkbox group keeps numbers', async () => {
    const { values } = await submitted(
      form([{ id: 'c', name: 'c', type: 'checkboxGroup', props: { label: 'Many', options: numeric } }]),
      undefined,
      () => fireEvent.click(screen.getByLabelText('Two'))
    );
    expect(values?.c).toEqual([2]);
  });
});

describe('required', () => {
  it('rejects an unrated rating', async () => {
    const { values, errors } = await submitted(
      form([{ id: 'r', name: 'r', type: 'rating', props: { label: 'Stars', required: true } }])
    );
    expect(values).toBeNull();
    expect(errors.r).toBeTruthy();
  });
});

describe('implied validation', () => {
  it.each([
    ['email', 'not-an-email'],
    ['url', 'nope'],
  ])('%s checks its own format', async (type, value) => {
    const { errors } = await submitted(form([{ id: 'f', name: 'f', type, props: { label: 'F' } }]), { f: value });
    expect(errors.f).toBeTruthy();
  });

  it('number enforces min and max', async () => {
    const { errors } = await submitted(
      form([{ id: 'n', name: 'n', type: 'number', props: { label: 'N', min: 1, max: 10 } }]),
      { n: 50 }
    );
    expect(errors.n).toBeTruthy();
  });
});

describe('phone and url values', () => {
  it('stores E.164 with the calling code and formats per country', async () => {
    const { values } = await submitted(
      form([{ id: 'p', name: 'p', type: 'phone', props: { label: 'Phone', countryCode: '+91' } }]),
      undefined,
      () => {
        const input = screen.getByLabelText('Phone') as HTMLInputElement;
        fireEvent.change(input, { target: { value: '98765 43210' } });
        expect(input.value).toBe('98765 43210');
      }
    );
    expect(values?.p).toBe('+919876543210');
  });

  it('does not cut long international numbers', async () => {
    const { values } = await submitted(
      form([{ id: 'p', name: 'p', type: 'phone', props: { label: 'Phone', countryCode: '+44' } }]),
      undefined,
      () => fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '7911 1234567' } })
    );
    expect(values?.p).toBe('+4479111234567');
  });

  it('adds the scheme to a bare address', async () => {
    const { values } = await submitted(
      form([{ id: 'u', name: 'u', type: 'url', props: { label: 'Site' } }]),
      undefined,
      () => {
        const input = screen.getByLabelText('Site');
        fireEvent.change(input, { target: { value: 'www.example.com' } });
        fireEvent.blur(input);
      }
    );
    expect(values?.u).toBe('https://www.example.com');
  });
});

describe('read-only', () => {
  it.each([
    ['checkbox', true, () => fireEvent.click(screen.getByRole('checkbox'))],
    ['switch', true, () => fireEvent.click(screen.getByRole('switch'))],
  ] as const)('%s cannot be toggled', async (type, initial, interact) => {
    const { values } = await submitted(
      form([{ id: 'f', name: 'f', type, props: { label: 'F', readOnly: true } }]),
      { f: initial },
      interact
    );
    expect(values?.f).toBe(initial);
  });
});

describe('hidden errors are revealed', () => {
  it('opens a collapsed panel and focuses its invalid field', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
    render(
      <KraftForm
        schema={form([
          {
            id: 'p',
            type: 'panel',
            props: { label: 'Billing', collapsible: true, defaultOpen: false },
            children: [{ id: 'vat', name: 'vat', type: 'text', props: { label: 'VAT number', required: true } }],
          },
        ])}
      />
    );
    // `defaultOpen: false` is honoured (panels always started open).
    expect(screen.getByRole('button', { name: /Billing/ }).getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Billing/ }).getAttribute('aria-expanded')).toBe('true'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('VAT number')));
    expect(screen.getByRole('status').textContent).toMatch(/1 field needs attention/);
  });

  it('waits for asynchronous validation before revealing', async () => {
    // `submitCount` rises when a submit starts, before errors exist; the
    // panel used to check then, see nothing, and never open.
    registerValidator('slowRequired', async (value) => {
      await new Promise((r) => setTimeout(r, 20));
      return value ? undefined : 'Needed';
    });
    render(
      <KraftForm
        schema={form([
          {
            id: 'p',
            type: 'panel',
            props: { label: 'Later', collapsible: true, defaultOpen: false },
            children: [
              { id: 'x', name: 'x', type: 'text', props: { label: 'X' }, validation: [{ type: 'custom', validator: 'slowRequired' }] },
            ],
          },
        ])}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Later/ }).getAttribute('aria-expanded')).toBe('true'));
  });

  it('switches to the tab holding the error', async () => {
    render(
      <KraftForm
        schema={form([
          {
            id: 'tabs',
            type: 'tabs',
            children: [
              { id: 't1', type: 'tab', props: { label: 'Contact' }, children: [{ id: 'a', name: 'a', type: 'text', props: { label: 'A' } }] },
              {
                id: 't2',
                type: 'tab',
                props: { label: 'Billing' },
                children: [{ id: 'b', name: 'b', type: 'text', props: { label: 'B', required: true } }],
              },
            ],
          },
        ])}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });
    await waitFor(() => expect(screen.getByRole('tab', { name: /Billing/ }).getAttribute('aria-selected')).toBe('true'));
  });
});

describe('after a failed submit (CORE-35)', () => {
  const syncFrames = () =>
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      cb(0);
      return 0;
    });
  const submit = () =>
    act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });

  it('focuses the first control of an invalid group, not the group', async () => {
    // The group carries aria-invalid and cannot take focus, so focus went nowhere.
    syncFrames();
    render(
      <KraftForm
        schema={form([
          {
            id: 'g',
            name: 'toppings',
            type: 'checkboxGroup',
            props: { label: 'Toppings', required: true, options: [{ value: 'ham', label: 'Ham' }, { value: 'egg', label: 'Egg' }] },
          },
        ])}
      />
    );
    await submit();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'Ham' })));
  });

  it('says it again on the next failed submit', async () => {
    syncFrames();
    render(<KraftForm schema={form([{ id: 'n', name: 'n', type: 'text', props: { label: 'Name', required: true } }])} />);
    await submit();
    const first = screen.getByRole('status').textContent;
    await submit();
    const second = screen.getByRole('status').textContent;
    expect(first).toMatch(/1 field needs attention/);
    expect(second).toMatch(/1 field needs attention/);
    // A live region announces a change; the same text twice says nothing.
    expect(second).not.toBe(first);
  });

  it('opens a collapsed panel drawn after the submit', async () => {
    // A wizard draws only its current step. The failed submit moves it to
    // the step with the error, whose panel mounts then — and stayed shut
    // over the error, having been drawn after the submit it reacts to.
    syncFrames();
    render(
      <KraftForm
        schema={form([
          {
            id: 'w',
            type: 'wizard',
            children: [
              { id: 's1', type: 'wizardStep', props: { label: 'Contact' }, children: [{ id: 'a', name: 'a', type: 'text', props: { label: 'A' } }] },
              {
                id: 's2',
                type: 'wizardStep',
                props: { label: 'Billing' },
                children: [
                  {
                    id: 'p',
                    type: 'panel',
                    props: { label: 'Company', collapsible: true, defaultOpen: false },
                    children: [{ id: 'vat', name: 'vat', type: 'text', props: { label: 'VAT number', required: true } }],
                  },
                ],
              },
            ],
          },
        ])}
      />
    );
    expect(screen.queryByRole('button', { name: /Company/ })).toBeNull();
    await act(async () => {
      fireEvent.submit(screen.getByLabelText('A').closest('form')!);
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Company/ }).getAttribute('aria-expanded')).toBe('true'));
  });
});

describe('url safety', () => {
  it.each([
    ['link', { label: 'Terms', href: 'javascript:alert(1)' }],
    ['link', { label: 'Terms', href: 'java\tscript:alert(1)' }],
  ])('%s never renders a javascript: href', (type, props) => {
    const { container } = render(<KraftForm schema={form([{ id: 'l', type, props }])} />);
    for (const a of container.querySelectorAll('a')) {
      expect(a.getAttribute('href') ?? '').not.toMatch(/script:/i);
    }
  });

  it('breadcrumb drops unsafe links', () => {
    const { container } = render(
      <KraftForm
        schema={form([{ id: 'b', type: 'breadcrumb', props: { items: [{ label: 'Bad', href: 'javascript:alert(1)' }, { label: 'End' }] } }])}
      />
    );
    expect(container.innerHTML).not.toMatch(/javascript:/i);
  });

  it('image refuses script URLs', () => {
    const { container } = render(<KraftForm schema={form([{ id: 'i', type: 'image', props: { src: 'javascript:alert(1)' } }])} />);
    expect(container.querySelector('img')).toBeNull();
  });

  it('button link mode checks its URL', () => {
    const { container } = render(
      <KraftForm schema={form([{ id: 'b', type: 'button', props: { label: 'Go', buttonType: 'link', href: 'javascript:alert(1)' } }])} />
    );
    expect(container.querySelector('a')?.getAttribute('href')).toBeNull();
  });
});

describe('rich text', () => {
  it('strips script from a stored value', () => {
    const { container } = render(
      <KraftForm
        schema={form([{ id: 'r', name: 'r', type: 'richtext', props: { label: 'Notes' } }])}
        initialValues={{ r: '<p>Hi<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script></p>' }}
      />
    );
    const editor = container.querySelector('.kwf-richtext-editor')!;
    expect(editor.innerHTML).toContain('Hi');
    expect(editor.innerHTML).not.toMatch(/onerror|<script/i);
  });

  it('does not trap the Tab key', () => {
    const { container } = render(<KraftForm schema={form([{ id: 'r', name: 'r', type: 'richtext', props: { label: 'Notes' } }])} />);
    const editor = container.querySelector('.kwf-richtext-editor')!;
    const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    editor.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe('structured inputs', () => {
  it('table opens with minRows and keeps numbers numeric', async () => {
    const { values } = await submitted(
      form([
        {
          id: 't',
          name: 't',
          type: 'table',
          props: { label: 'Lines', minRows: 2, columns: [{ id: 'qty', header: 'Qty', type: 'number' }] },
        },
      ]),
      undefined,
      () => fireEvent.change(screen.getByLabelText('Qty, Row 1'), { target: { value: '3' } })
    );
    expect(values?.t).toEqual([{ qty: 3 }, { qty: null }]);
  });

  it('file upload explains a rejected file', async () => {
    render(<KraftForm schema={form([{ id: 'f', name: 'f', type: 'file', props: { label: 'Doc', accept: '.pdf' } }])} />);
    const input = screen.getByLabelText('Doc') as HTMLInputElement;
    const file = new File(['x'], 'photo.png', { type: 'image/png' });
    await act(async () => {
      fireEvent.change(input, { target: { files: [file] } });
    });
    expect(screen.getByRole('alert').textContent).toMatch(/photo\.png: file type not allowed/);
  });

  it('autocomplete restricted to the list drops free text on blur', async () => {
    const { values } = await submitted(
      form([
        {
          id: 'a',
          name: 'a',
          type: 'autocomplete',
          props: { label: 'City', allowCustomValue: false, options: [{ value: 'blr', label: 'Bengaluru' }] },
        },
      ]),
      undefined,
      () => {
        const input = screen.getByLabelText('City');
        fireEvent.change(input, { target: { value: 'Atlantis' } });
        fireEvent.blur(input);
      }
    );
    expect(values?.a).toBe('');
  });
});

describe('remote options', () => {
  it('loads and maps options from optionsUrl', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: [{ id: 7, name: 'Seven' }] }), { status: 200 })
    );
    render(
      <KraftForm
        allowedApiHosts={['api.example.com']}
        schema={form([
          {
            id: 's',
            name: 's',
            type: 'radio',
            props: {
              label: 'Remote',
              optionsUrl: 'https://api.example.com/remote-options',
              optionsMapping: { itemsPath: 'data', valueField: 'id', labelField: 'name' },
            },
          },
        ])}
      />
    );
    await waitFor(() => expect(screen.getByRole('radio', { name: 'Seven' })).toBeTruthy());
  });
});

describe('buttons', () => {
  it('a reset button resets the form', async () => {
    render(
      <KraftForm
        schema={form([
          { id: 't', name: 't', type: 'text', props: { label: 'Name' } },
          { id: 'rb', type: 'button', props: { label: 'Start over', buttonType: 'reset' } },
        ])}
        initialValues={{ t: 'first' }}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'edited' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await waitFor(() => expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('first'));
  });
});

describe('ids', () => {
  it('the designer canvas does not reuse the published form’s ids', () => {
    // The canvas and the preview render together; equal ids pointed the
    // preview's labels at the canvas's inputs.
    const schema = form([{ id: 'email', name: 'email', type: 'text', props: { label: 'Email' } }]);
    const { container } = render(
      <>
        <KraftFormProvider schema={schema}>
          <RenderModeProvider mode="design">
            <FormRenderer asForm={false} />
          </RenderModeProvider>
        </KraftFormProvider>
        <KraftForm schema={schema} />
      </>
    );
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    expect(container.querySelector('form input[id$="email"]')).not.toBeNull();
  });

  it('two forms whose fields share ids repeat none (CORE-36)', () => {
    // The examples call fields f1, f2, …; two such forms on a page had the
    // same DOM ids, and a label could name the other form's input.
    const schema = (id: string) => form([{ id: 'f1', name: id, type: 'text', props: { label: id } }]);
    const { container } = render(
      <>
        <KraftForm schema={{ ...schema('email'), id: 'signup' }} />
        <KraftForm schema={{ ...schema('phone'), id: 'contact' }} />
      </>
    );
    const ids = [...container.querySelectorAll('[id]')].map((element) => element.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    // Each label still names its own input.
    expect(screen.getByLabelText('email').getAttribute('name')).toBe('email');
    expect(screen.getByLabelText('phone').getAttribute('name')).toBe('phone');
  });

  it('keeps the field ids as they are with idPrefix=""', () => {
    const { container } = render(<KraftForm schema={form([{ id: 'email', type: 'text', props: { label: 'Email' } }])} idPrefix="" />);
    expect(container.querySelector('#email')).not.toBeNull();
  });
});

describe('popups keep the form’s theme', () => {
  it('renders a picker inside the form root, not at the end of <body>', async () => {
    // Portalled to <body>, popups lost the form's custom colours, dark mode
    // and text direction.
    render(
      <KraftForm
        schema={form([{ id: 'd', name: 'd', type: 'date', props: { label: 'Due' } }])}
        theme={{ primary: '#e11d48' }}
      />
    );
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Due'));
    });
    const dialog = screen.getByRole('dialog');
    expect(dialog.closest('.kwf-root')).not.toBeNull();
  });
});

describe('keyboard', () => {
  it('multi-select is operable without a mouse', async () => {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([
          { id: 'm', name: 'm', type: 'multiselect', props: { label: 'Tags', options: [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }] } },
        ])}
        handlers={{ onSubmit }}
      />
    );
    const combo = screen.getByRole('combobox');
    await act(async () => combo.focus());
    await act(async () => void fireEvent.keyDown(combo, { key: 'ArrowDown' }));
    await act(async () => void fireEvent.keyDown(combo, { key: 'ArrowDown' }));
    await act(async () => void fireEvent.keyDown(combo, { key: 'Enter' }));
    expect(screen.getByRole('option', { name: 'Beta' }).getAttribute('aria-selected')).toBe('true');
    await act(async () => void fireEvent.keyDown(combo, { key: 'Escape' }));
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
    });
    expect(onSubmit.mock.calls[0][0].m).toEqual(['b']);
  });
});

describe('a component that throws stays inside its field (ARCH-03)', () => {
  it('keeps the form when one field throws while rendering (probe F1)', async () => {
    // The probe was a QR value past the code's capacity, which no longer
    // throws (FLD-03); any component that does stands in for it.
    registerFieldType({
      type: 'throwsWhileRendering',
      label: 'Throws',
      component: () => {
        throw new RangeError('Data too long');
      },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRenderError = vi.fn();
    render(
      <KraftForm
        schema={form([
          { id: 'n', name: 'name', type: 'text', props: { label: 'Name' } },
          { id: 'q', name: 'qr', type: 'throwsWhileRendering', props: { label: 'QR' } },
        ])}
        initialValues={{ name: 'Ada' }}
        handlers={{ onRenderError }}
      />
    );
    // The field is replaced by a notice; the form and what was typed stay.
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Ada');
    expect(screen.getByRole('button', { name: 'Submit' })).toBeTruthy();
    expect(onRenderError).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: 'q' }));
  });
});

describe('schemas checked and brought up to date (ARCH-05)', () => {
  it('renders a type written as an older README spelled it', () => {
    render(
      <KraftForm
        schema={form([
          { id: 'm', name: 'toppings', type: 'multiSelect', props: { label: 'Toppings', options: [{ value: 'a', label: 'A' }] } },
        ])}
      />
    );
    expect(screen.queryByText(/Unknown field type/)).toBeNull();
    expect(screen.getByText('Toppings')).toBeTruthy();
  });

  it('says what is wrong with a schema in development (probes P9, P10)', () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(
        <KraftForm
          schema={form([
            { id: 'a', name: 'email', type: 'text', props: { label: 'Email', required: true } },
            { id: 'b', name: 'email', type: 'text', props: { label: 'Email again' }, validation: [{ type: 'requird' }] },
          ])}
        />
      );
      const report = warn.mock.calls.map((call) => String(call[0])).find((text) => text.includes('[KraftWizard] Schema'));
      expect(report).toMatch(/"email" is also the key/);
      expect(report).toMatch(/requird/);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });
});

describe('slider and range start inside their own limits (FLD-05)', () => {
  // The type's default was 0 (a range {0, 100}) whatever the props said: an
  // untouched "Age" slider with `min: 18` blocked submit with "Must be at
  // least 18", and its thumb was drawn off the track.
  it('an untouched slider submits its minimum', async () => {
    const { values, errors } = await submitted(
      form([{ id: 'age', name: 'age', type: 'slider', props: { label: 'Age', min: 18, max: 99 } }])
    );
    expect(errors).toEqual({});
    expect(values).toMatchObject({ age: 18 });
  });

  it('an untouched range spans its own limits', async () => {
    const { values } = await submitted(
      form([{ id: 'budget', name: 'budget', type: 'range', props: { label: 'Budget', min: 100, max: 500 } }])
    );
    expect(values).toMatchObject({ budget: { min: 100, max: 500 } });
  });

  it('keeps a default the field declares', async () => {
    const { values } = await submitted(
      form([{ id: 'age', name: 'age', type: 'slider', defaultValue: 30, props: { label: 'Age', min: 18, max: 99 } }])
    );
    expect(values).toMatchObject({ age: 30 });
  });

  it('starts each repeater item’s slider inside its limits too', async () => {
    const schema = form([
      {
        id: 'r',
        name: 'guests',
        type: 'repeater',
        props: { label: 'Guests', minItems: 1 },
        children: [{ id: 'g-age', name: 'age', type: 'slider', props: { label: 'Guest age', min: 12, max: 99 } }],
      },
    ]);
    const { values } = await submitted(schema);
    expect(values).toMatchObject({ guests: [{ age: 12 }] });
  });
});

describe('a QR code value too long to encode (FLD-03)', () => {
  // qrcode.react throws "Data too long" during render past the code's
  // capacity, and the input had no limit: pasting a vCard took the form down
  // (and, behind an error boundary, still replaced the field — input and all).
  it('explains the limit and keeps the field usable', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <KraftForm
        schema={form([
          { id: 'name', name: 'name', type: 'text', props: { label: 'Name' } },
          { id: 'qr', name: 'qr', type: 'qrcode', props: { label: 'QR value', level: 'M' } },
        ])}
      />
    );
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Ada' } });
    const qr = screen.getByLabelText('QR value') as HTMLInputElement;
    fireEvent.change(qr, { target: { value: 'x'.repeat(2400) } });

    expect(screen.getByLabelText('QR value')).toBe(qr);
    expect(screen.getByText(/too long for a QR code/i)).toBeTruthy();
    expect(screen.queryByText(/could not be shown/i)).toBeNull();
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Ada');

    // Shortened again, the code comes back.
    fireEvent.change(qr, { target: { value: 'https://example.com' } });
    expect(screen.getByRole('img', { name: /QR code/ })).toBeTruthy();
  });

  it('counts bytes, not characters, against a stricter level', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<KraftForm schema={form([{ id: 'qr', name: 'qr', type: 'qrcode', props: { label: 'QR value', level: 'H' } }])} />);
    // 700 three-byte characters: 2,100 bytes, past level H's 1,273.
    fireEvent.change(screen.getByLabelText('QR value'), { target: { value: '€'.repeat(700) } });
    expect(screen.getByText(/too long for a QR code/i)).toBeTruthy();
  });
});

describe('the time picker’s OK (FLD-12)', () => {
  // With no value the picker showed 9:00 AM, but OK only closed the popup and
  // choosing 9 again changed nothing: a user confirmed 9:00 and submitted an
  // empty field.
  async function confirmWithOk(initialValues?: Record<string, unknown>) {
    const onSubmit = vi.fn();
    render(
      <KraftForm
        schema={form([{ id: 't', name: 'start', type: 'time', props: { label: 'Start time' } }])}
        initialValues={initialValues}
        handlers={{ onSubmit }}
      />
    );
    await act(async () => void fireEvent.click(screen.getByRole('combobox', { name: /Start time/ })));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'OK' })));
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    return onSubmit;
  }

  it('saves the time it shows', async () => {
    expect(await confirmWithOk()).toHaveBeenCalledWith(expect.objectContaining({ start: '09:00' }));
  });

  it('keeps a time already chosen', async () => {
    expect(await confirmWithOk({ start: '14:30' })).toHaveBeenCalledWith(expect.objectContaining({ start: '14:30' }));
  });
});

describe('a formatted number stores what it shows (FLD-14)', () => {
  // An integer field showed 3 but stored 2.5; two decimals showed 20.00 but
  // stored 19.999; a percentage stored 0.12300000000000001.
  const typed = async (props: Record<string, unknown>, text: string) => {
    cleanup();
    const { values } = await submitted(
      form([{ id: 'n', name: 'n', type: 'numberFormat', props: { label: 'Amount', ...props } }]),
      undefined,
      () => {
        const input = screen.getByLabelText('Amount');
        fireEvent.focus(input);
        fireEvent.change(input, { target: { value: text } });
        fireEvent.blur(input);
      }
    );
    return { stored: values?.n, shown: (screen.getByLabelText('Amount') as HTMLInputElement).value };
  };

  it('rounds an integer', async () => {
    expect(await typed({ format: 'integer' }, '2.5')).toEqual({ stored: 3, shown: '3' });
  });

  it('rounds to its decimal places', async () => {
    expect(await typed({ format: 'decimal', decimalPlaces: 2, thousandSeparator: false }, '19.999')).toEqual({
      stored: 20,
      shown: '20.00',
    });
    expect(await typed({ format: 'decimal', decimalPlaces: 2, thousandSeparator: false }, '1.005')).toMatchObject({ stored: 1.01 });
  });

  it('stores a percentage without floating-point noise', async () => {
    expect(await typed({ format: 'percentage', decimalPlaces: 2 }, '12.3')).toMatchObject({ stored: 0.123 });
    expect(await typed({ format: 'percentage', decimalPlaces: 0 }, '12.6')).toMatchObject({ stored: 0.13, shown: '13%' });
  });

  it('rounds a currency to its own minor unit', async () => {
    expect(await typed({ format: 'currency', currency: 'JPY' }, '1234.5')).toMatchObject({ stored: 1235 });
  });
});

describe('suggestion lists close when focus leaves them (FLD-16)', () => {
  // Only a mouse press outside closed them; tabbing away left the list open,
  // `aria-expanded` true, and the list over the next field.
  const options = [
    { value: 'a', label: 'Apple' },
    { value: 'b', label: 'Banana' },
  ];

  it('closes the autocomplete list on tabbing to the next field', () => {
    render(
      <KraftForm
        schema={form([
          { id: 'f', name: 'fruit', type: 'autocomplete', props: { label: 'Fruit', options } },
          { id: 'n', name: 'note', type: 'text', props: { label: 'Note' } },
        ])}
      />
    );
    const fruit = screen.getByRole('combobox', { name: 'Fruit' });
    fireEvent.focus(fruit);
    expect(fruit).toHaveAttribute('aria-expanded', 'true');
    fireEvent.blur(fruit, { relatedTarget: screen.getByLabelText('Note') });
    expect(fruit).toHaveAttribute('aria-expanded', 'false');
  });

  it('closes the multi-select list on tabbing to the next field', () => {
    render(
      <KraftForm
        schema={form([
          { id: 'f', name: 'fruit', type: 'multiselect', props: { label: 'Fruit', options } },
          { id: 'n', name: 'note', type: 'text', props: { label: 'Note' } },
        ])}
      />
    );
    const fruit = screen.getByRole('combobox', { name: 'Fruit' });
    fireEvent.keyDown(fruit, { key: 'ArrowDown' });
    expect(fruit).toHaveAttribute('aria-expanded', 'true');
    fireEvent.blur(fruit, { relatedTarget: screen.getByLabelText('Note') });
    expect(fruit).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the Tooltip field (LAY-05)', () => {
  // The trigger was a span holding an aria-hidden icon: not focusable, with
  // no name, and Radix's tooltip ignores touch — keyboard, screen-reader and
  // phone users could not reach the content at all.
  const tooltip = () =>
    render(
      <KraftForm
        schema={form([
          { id: 'tip', type: 'tooltip', props: { label: 'About VAT', content: 'VAT is added at checkout.' } },
        ])}
      />
    );

  it('is a named button in the tab order', () => {
    tooltip();
    const trigger = screen.getByRole('button', { name: 'About VAT' });
    expect(trigger.tabIndex).toBe(0);
  });

  it('shows its content when focused, and describes the button by it', async () => {
    tooltip();
    const trigger = screen.getByRole('button', { name: 'About VAT' });
    await act(async () => void fireEvent.focus(trigger));
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('VAT is added at checkout.');
    expect(trigger.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('opens and closes on a tap', async () => {
    tooltip();
    const trigger = screen.getByRole('button', { name: 'About VAT' });
    const tap = async () =>
      act(async () => {
        fireEvent.pointerDown(trigger, { pointerType: 'touch' });
        fireEvent.click(trigger);
      });
    await tap();
    expect(await screen.findByRole('tooltip')).toBeTruthy();
    await tap();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('a date range is stored whole (FLD-13)', () => {
  // Picking the start stored { start, end: '' } at once, closing the popup
  // kept it, and an object with any member set passed `required`: booking
  // forms submitted half-open ranges. Presets ignored the field's limits and
  // were English whatever the form's language.
  const renderRange = (props: Record<string, unknown> = {}, handlers = {}, locale?: string) =>
    render(
      <KraftForm
        schema={form([
          { id: 'd', name: 'stay', type: 'dateRange', props: { label: 'Stay', ...props }, validation: [{ type: 'required' }] },
        ])}
        handlers={handlers}
        locale={locale}
      />
    );
  const openPicker = () => act(async () => void fireEvent.click(screen.getByRole('combobox', { name: /^Stay/ })));
  const days = () => Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-date]:not([disabled])'));
  const submit = () => act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));

  it('stores nothing for a start without an end', async () => {
    const onSubmit = vi.fn();
    renderRange({}, { onSubmit });
    await openPicker();
    await act(async () => void fireEvent.click(days()[0]));
    await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));
    await submit();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('stores both ends once the end is chosen', async () => {
    const onSubmit = vi.fn();
    renderRange({}, { onSubmit });
    await openPicker();
    const [first, , , fourth] = days();
    await act(async () => void fireEvent.click(first));
    await act(async () => void fireEvent.click(days().find((d) => d.dataset.date === fourth.dataset.date)!));
    await submit();
    expect(onSubmit).toHaveBeenCalledWith({ stay: { start: first.dataset.date, end: fourth.dataset.date } });
  });

  it('keeps a preset inside the field’s limits, and offers none that falls outside them', async () => {
    const onSubmit = vi.fn();
    renderRange({ disablePast: true }, { onSubmit });
    await openPicker();
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Last 7 days' })));
    await submit();
    const { start, end } = onSubmit.mock.calls[0][0].stay;
    expect(start).toBe(end);

    cleanup();
    renderRange({ minDate: '2999-01-01' });
    await openPicker();
    expect(screen.getByRole('button', { name: 'Last 30 days' })).toBeDisabled();
  });

  it('names its presets in the form’s language', async () => {
    renderRange({}, {}, 'es');
    await openPicker();
    expect(screen.getByRole('button', { name: 'Últimos 7 días' })).toBeTruthy();
  });
});

describe('date and time pickers say what is chosen (FLD-06)', () => {
  // Each trigger is a button named by its <label for>, which replaces the
  // button's own text in its accessible name: the screen reader said "Due",
  // never the date shown on it.
  it.each([
    ['date', '2026-01-10', /^Due .*2026/],
    ['time', '14:30', /^Due .*(2:30|14:30)/],
    ['datetime', '2026-01-10T14:30', /^Due .*2026/],
    ['dateRange', { start: '2026-01-10', end: '2026-01-12' }, /^Due .*2026.*2026/],
  ] as const)('%s', (type, value, name) => {
    render(
      <KraftForm
        schema={form([{ id: 'f', name: 'due', type, props: { label: 'Due' } }])}
        initialValues={{ due: value }}
      />
    );
    expect(screen.getByRole('combobox', { name })).toBeTruthy();
  });
});

describe('the phone field stores real E.164 numbers (FLD-04)', () => {
  // With +44, "07911 123456" was stored +4407911123456 — the national trunk
  // 0 kept — a pasted "+44…" in a +1 field became +1447…, a +1 field took up
  // to 14 digits, and each keystroke moved the caret to the end.
  const phone = (countryCode: string, initial?: string) => {
    cleanup();
    render(
      <KraftForm
        schema={form([{ id: 'p', name: 'phone', type: 'phone', props: { label: 'Phone', countryCode } }])}
        initialValues={initial ? { phone: initial } : undefined}
      />
    );
    return screen.getByLabelText('Phone') as HTMLInputElement;
  };
  const stored = async () => {
    let value: unknown;
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Submit' })));
    return value;
  };

  it('drops the national trunk 0', async () => {
    const onSubmit = vi.fn();
    cleanup();
    render(<KraftForm schema={form([{ id: 'p', name: 'phone', type: 'phone', props: { label: 'Phone', countryCode: '+44' } }])} handlers={{ onSubmit }} />);
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '07911 123456' } });
    await stored();
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ phone: '+447911123456' }));
  });

  it('keeps the leading 0 where it is part of the number (Italy)', () => {
    const input = phone('+39');
    fireEvent.change(input, { target: { value: '06 1234 5678' } });
    expect(input.value.replace(/\D/g, '')).toBe('0612345678');
  });

  it('caps a North American number at ten digits', () => {
    const input = phone('+1');
    fireEvent.change(input, { target: { value: '55512345678999' } });
    expect(input.value).toBe('(555) 123-4567');
  });

  it('refuses a number pasted with another country’s code', () => {
    const input = phone('+1', '+15551234567');
    fireEvent.change(input, { target: { value: '+44 7911 123456' } });
    expect(input.value).toBe('(555) 123-4567');
  });

  it('keeps the caret after the digit typed', () => {
    const input = phone('+1', '+15551234567');
    // "(555) 1|23-4567" → type "9".
    input.setSelectionRange(7, 7);
    fireEvent.change(input, { target: { value: '(555) 1923-4567', selectionStart: 8, selectionEnd: 8 } });
    expect(input.value).toBe('(555) 192-3456');
    expect(input.selectionStart).toBe(8);
  });
});

describe('column groups (LAY-07)', () => {
  // The grid used `props.columns` (default 2) while the designer adds and
  // removes column children without updating it, so a third column wrapped
  // alone; spans above 6 mapped to no class; nothing stacked on a phone.
  const tracks = (container: HTMLElement) =>
    (container.querySelector('.kwf-column-group') as HTMLElement).style.getPropertyValue('--kwf-columns');
  const text = (id: string) => ({ id, name: id, type: 'text', props: { label: id } });

  it('lays out every column at its relative width', () => {
    const { container } = render(
      <KraftForm
        schema={form([
          {
            id: 'g',
            type: 'columnGroup',
            props: { columns: 2 },
            children: [
              { id: 'c1', type: 'column', props: { span: 8 }, children: [text('a')] },
              { id: 'c2', type: 'column', props: { span: 4 }, children: [text('b')] },
              { id: 'c3', type: 'column', children: [text('c')] },
            ],
          },
        ])}
      />
    );
    expect(tracks(container)).toBe('minmax(0, 8fr) minmax(0, 4fr) minmax(0, 1fr)');
  });

  it('leaves out a column its conditions hide', () => {
    const { container } = render(
      <KraftForm
        schema={form([
          text('mode'),
          {
            id: 'g',
            type: 'columnGroup',
            children: [
              { id: 'c1', type: 'column', children: [text('a')] },
              {
                id: 'c2',
                type: 'column',
                conditions: [{ when: { field: 'mode', operator: 'equals', value: 'simple' }, then: { action: 'hide' } }],
                children: [text('b')],
              },
            ],
          },
        ])}
      />
    );
    expect(tracks(container)).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    fireEvent.change(screen.getByLabelText('mode'), { target: { value: 'simple' } });
    expect(tracks(container)).toBe('minmax(0, 1fr)');
  });

  it('takes any number of cells per row', () => {
    const { container } = render(
      <KraftForm
        schema={form([
          { id: 'g', type: 'columnGroup', props: { columns: 7 }, children: [{ id: 'h', type: 'headerCell', props: { label: 'Mon' } }] },
        ])}
      />
    );
    expect(tracks(container)).toBe('repeat(7, minmax(0, 1fr))');
  });
});
