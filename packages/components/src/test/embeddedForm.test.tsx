import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '../register';

/**
 * Embedded forms (CORE-03).
 *
 * An embedded form's fields rendered into the parent store, which had been
 * compiled from the parent schema alone: a required "Tax ID" inside one showed
 * its asterisk and submitted as nothing. A schema that embedded itself kept
 * fetching and nesting, and a response with no `fields` array made the
 * renderer fall back to the *parent's* fields — which contain the embed —
 * recursing until the tab froze. Embedding one section twice (billing and
 * shipping) bound both copies to the same keys.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const taxSection: FormSchema = {
  id: 'tax-details',
  version: '1',
  fields: [
    { id: 'tax-id', name: 'taxId', type: 'text', props: { label: 'Tax ID', required: true } },
    { id: 'vat', name: 'vatRegistered', type: 'checkbox', props: { label: 'VAT registered' } },
  ],
};

const addressSection: FormSchema = {
  id: 'address',
  version: '1',
  fields: [{ id: 'street', name: 'street', type: 'text', props: { label: 'Street', required: true } }],
};

const submitButton: FieldDefinition = {
  id: 'submit',
  type: 'button',
  props: { label: 'Submit', buttonType: 'submit' },
};

const host = (...fields: FieldDefinition[]): FormSchema => ({
  id: 'host',
  version: '1',
  settings: {},
  fields: [...fields, submitButton],
});

const embed = (name: string, props: Record<string, unknown>, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: `embed-${name}`,
  name,
  type: 'embeddedForm',
  props: { label: name, ...props },
  ...extra,
});

function renderForm(schema: FormSchema, initialValues?: Record<string, unknown>) {
  const onSubmit = vi.fn();
  const onError = vi.fn();
  // The forms these tests fetch live on another host, which the form allows (SEC-03).
  render(<KraftForm schema={schema} initialValues={initialValues} handlers={{ onSubmit, onError }} allowedApiHosts={['forms.example']} />);
  return { onSubmit, onError };
}

async function clickSubmit() {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  });
}

/** A `fetch` that serves JSON per URL and counts calls, capped so a loop ends. */
function serve(routes: Record<string, unknown>, cap = 25) {
  let calls = 0;
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    calls += 1;
    if (calls > cap) return new Response('{}', { status: 500 });
    const url = String(input);
    if (!(url in routes)) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(routes[url]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  });
}

const fetchedUrls = (spy: ReturnType<typeof serve>) => spy.mock.calls.map(([input]) => String(input));

describe('validation of embedded fields (probe E1)', () => {
  it('blocks submit on a blank required field inside an inline embedded form', async () => {
    const { onSubmit, onError } = renderForm(host(embed('company', { formSchema: taxSection })));

    await clickSubmit();

    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ 'company.taxId': expect.any(String) });
    // The error is on the control the user can see.
    expect(screen.getByLabelText(/Tax ID/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('submits the embedded values under the embed’s own key, defaults included', async () => {
    const { onSubmit } = renderForm(host(embed('company', { formSchema: taxSection })));

    fireEvent.change(screen.getByLabelText(/Tax ID/), { target: { value: 'GB123' } });
    await clickSubmit();

    expect(onSubmit).toHaveBeenCalledWith({ company: { taxId: 'GB123', vatRegistered: false } });
  });

  it('validates a form fetched from formUrl once it has loaded', async () => {
    serve({ 'https://forms.example/tax.json': taxSection });
    const { onSubmit, onError } = renderForm(
      host(embed('company', { formUrl: 'https://forms.example/tax.json' }))
    );

    await screen.findByLabelText(/Tax ID/);
    await clickSubmit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith({ 'company.taxId': expect.any(String) });

    fireEvent.change(screen.getByLabelText(/Tax ID/), { target: { value: 'GB123' } });
    await clickSubmit();
    expect(onSubmit).toHaveBeenCalledWith({ company: { taxId: 'GB123', vatRegistered: false } });
  });

  it('starts from initialValues given for the section', async () => {
    const { onSubmit } = renderForm(host(embed('company', { formSchema: taxSection })), {
      company: { taxId: 'FR987', vatRegistered: true, accountId: 42 },
    });

    expect(screen.getByLabelText(/Tax ID/)).toHaveValue('FR987');
    await clickSubmit();
    // Keys the section does not render (an id from the host's record) survive.
    expect(onSubmit).toHaveBeenCalledWith({
      company: { taxId: 'FR987', vatRegistered: true, accountId: 42 },
    });
  });

  it('does not validate the fields of an embedded form a condition hides', async () => {
    const hidden = embed('company', { formSchema: taxSection }, {
      conditions: [
        {
          when: { field: 'isBusiness', operator: 'equals', value: true },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    });
    const { onSubmit, onError } = renderForm(
      host({ id: 'is-business', name: 'isBusiness', type: 'checkbox', props: { label: 'I am a business' } }, hidden)
    );

    await clickSubmit();
    expect(screen.queryByLabelText(/Tax ID/)).toBeNull();
    expect(onError).not.toHaveBeenCalled();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('evaluates conditions inside the embedded form against its own fields', async () => {
    const section: FormSchema = {
      id: 'vat',
      version: '1',
      fields: [
        { id: 'vat-registered', name: 'vatRegistered', type: 'checkbox', props: { label: 'VAT registered' } },
        {
          id: 'vat-number',
          name: 'vatNumber',
          type: 'text',
          props: { label: 'VAT number', required: true },
          conditions: [
            {
              when: { field: 'vatRegistered', operator: 'equals', value: true },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
      ],
    };
    const { onSubmit, onError } = renderForm(host(embed('company', { formSchema: section })));

    expect(screen.queryByLabelText(/VAT number/)).toBeNull();
    await clickSubmit();
    // Hidden, so neither validated nor submitted.
    expect(onSubmit).toHaveBeenCalledWith({ company: { vatRegistered: false } });

    fireEvent.click(screen.getByLabelText(/VAT registered/));
    expect(await screen.findByLabelText(/VAT number/)).toBeTruthy();
    await clickSubmit();
    expect(onError).toHaveBeenCalledWith({ 'company.vatNumber': expect.any(String) });
  });
});

describe('the same section embedded twice', () => {
  it('keeps billing and shipping apart, in values and in the DOM', async () => {
    const { onSubmit } = renderForm(
      host(embed('billing', { formSchema: addressSection }), embed('shipping', { formSchema: addressSection }))
    );

    const [billing, shipping] = screen.getAllByLabelText(/Street/);
    fireEvent.change(billing, { target: { value: '1 Main St' } });
    expect(shipping).toHaveValue('');
    fireEvent.change(shipping, { target: { value: '9 Dock Rd' } });

    // No two elements share an id, so each label still names its own input.
    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);

    await clickSubmit();
    expect(onSubmit).toHaveBeenCalledWith({
      billing: { street: '1 Main St' },
      shipping: { street: '9 Dock Rd' },
    });
  });
});

describe('bounded loading (probe E2)', () => {
  it('stops at a form that embeds itself', async () => {
    const url = 'https://forms.example/loop.json';
    const loop: FormSchema = {
      id: 'loop',
      version: '1',
      fields: [
        { id: 'note', name: 'note', type: 'text', props: { label: 'Note' } },
        { id: 'again', name: 'again', type: 'embeddedForm', props: { formUrl: url } },
      ],
    };
    const spy = serve({ [url]: loop });
    renderForm(host(embed('section', { formUrl: url })));

    expect(await screen.findByLabelText('Note')).toBeTruthy();
    expect(await screen.findByText(/embeds itself/i)).toBeTruthy();
    // Let any further fetches the loop would start settle before counting.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fetchedUrls(spy)).toEqual([url]);
    expect(screen.getAllByLabelText('Note')).toHaveLength(1);
  });

  it('stops a cycle that runs through several forms', async () => {
    const a = 'https://forms.example/a.json';
    const b = 'https://forms.example/b.json';
    const spy = serve({
      [a]: { id: 'a', version: '1', fields: [{ id: 'to-b', name: 'toB', type: 'embeddedForm', props: { formUrl: b } }] },
      [b]: { id: 'b', version: '1', fields: [{ id: 'to-a', name: 'toA', type: 'embeddedForm', props: { formUrl: a } }] },
    });
    renderForm(host(embed('section', { formUrl: a })));

    expect(await screen.findByText(/embeds itself/i)).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fetchedUrls(spy)).toEqual([a, b]);
  });

  it('stops nesting at a fixed depth', async () => {
    const routes: Record<string, unknown> = {};
    for (let i = 0; i < 12; i++) {
      routes[`https://forms.example/d${i}.json`] = {
        id: `d${i}`,
        version: '1',
        fields: [
          { id: `next-${i}`, name: `next${i}`, type: 'embeddedForm', props: { formUrl: `https://forms.example/d${i + 1}.json` } },
        ],
      };
    }
    const spy = serve(routes);
    renderForm(host(embed('section', { formUrl: 'https://forms.example/d0.json' })));

    expect(await screen.findByText(/nested too deeply/i)).toBeTruthy();
    expect(spy.mock.calls.length).toBeLessThan(12);
  });

  it('fetches a form embedded twice only once', async () => {
    const url = 'https://forms.example/address.json';
    const spy = serve({ [url]: addressSection });
    renderForm(host(embed('billing', { formUrl: url }), embed('shipping', { formUrl: url })));

    await waitFor(() => expect(screen.getAllByLabelText(/Street/)).toHaveLength(2));
    expect(fetchedUrls(spy)).toEqual([url]);
  });
});

describe('a response that is not a form', () => {
  it('rejects an inline schema without fields instead of rendering the parent form inside itself', () => {
    renderForm(
      host(
        { id: 'name', name: 'name', type: 'text', props: { label: 'Your name' } },
        embed('section', { formSchema: { id: 'broken' } })
      )
    );

    expect(screen.getByText(/not a form/i)).toBeTruthy();
    expect(screen.getAllByLabelText('Your name')).toHaveLength(1);
  });

  it('rejects an API envelope without recursing into the parent form', async () => {
    const url = 'https://forms.example/envelope.json';
    const spy = serve({ [url]: { data: { fields: [] } } });
    renderForm(
      host(
        { id: 'name', name: 'name', type: 'text', props: { label: 'Your name' } },
        embed('section', { formUrl: url })
      )
    );

    expect(await screen.findByText(/not a form/i)).toBeTruthy();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(fetchedUrls(spy)).toEqual([url]);
    expect(screen.getAllByLabelText('Your name')).toHaveLength(1);
  });
});
