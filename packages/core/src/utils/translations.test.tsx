// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import { render, screen, cleanup, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { KraftForm, registerFieldType, type FormHandle } from '../index';
import { translateSchema, translationFor } from './translations';
import { validateSchema } from './validateSchema';
import type { FieldComponentProps, FormSchema } from '../types/schema';
import { createRef } from 'react';

/**
 * A schema's own text in other languages (`translations`): each field's
 * text props, option labels and rule messages, and the form's title, read
 * for the form's locale by exact tag, else language. A schema without them
 * is untouched.
 */

function Choice(props: FieldComponentProps) {
  const options = (props.field.props?.options ?? []) as Array<{ value: unknown; label: string } | string>;
  return (
    <label>
      {String(props.field.props?.label)}
      <select aria-label={String(props.field.props?.label)} data-placeholder={String(props.field.props?.placeholder ?? '')}>
        {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={String(o.value)}>{o.label}</option>))}
      </select>
      {props.error ? <span role="alert">{props.error}</span> : null}
    </label>
  );
}
beforeAll(() => registerFieldType({ type: 'choice', component: Choice, label: 'Choice', defaultValue: '' }));
afterEach(cleanup);

const schema: FormSchema = {
  id: 'order',
  version: '1',
  title: 'Order',
  settings: { translations: { es: { title: 'Pedido', description: 'Su pedido' } } },
  fields: [
    {
      id: 'size',
      name: 'size',
      type: 'choice',
      props: { label: 'Size', placeholder: 'Pick one', options: [{ value: 1, label: 'Small' }, 'Large'] },
      validation: [{ type: 'required', message: 'Choose a size' }],
      translations: {
        es: { label: 'Talla', placeholder: 'Elija una', options: { '1': 'Pequeña', Large: 'Grande' }, messages: { required: 'Elija una talla' } },
        'es-MX': { label: 'Tamaño' },
      },
    },
    { id: 'box', type: 'container', children: [{ id: 'note', name: 'note', type: 'choice', props: { label: 'Note' }, translations: { fr: { label: 'Remarque' } } }] },
  ],
};

describe('translateSchema', () => {
  it('reads the entry for the locale: exact tag, else language, else a tag of that language', () => {
    const table = { es: 'es', 'es-MX': 'mx', 'fr-CA': 'ca' };
    expect(translationFor(table, 'es-MX')).toBe('mx');
    expect(translationFor(table, 'es_mx')).toBe('mx');
    expect(translationFor(table, 'es-AR')).toBe('es');
    expect(translationFor(table, 'fr-FR')).toBe('ca');
    expect(translationFor(table, 'de')).toBeUndefined();
  });

  it('translates text props, option labels, rule messages and the form’s title, inside containers too', () => {
    const es = translateSchema(schema, 'es');
    expect(es.title).toBe('Pedido');
    expect(es.description).toBe('Su pedido');
    expect(es.fields[0].props).toMatchObject({ label: 'Talla', placeholder: 'Elija una', options: [{ value: 1, label: 'Pequeña' }, { value: 'Large', label: 'Grande' }] });
    expect(es.fields[0].validation).toEqual([{ type: 'required', message: 'Elija una talla' }]);
    expect(translateSchema(schema, 'es-MX').fields[0].props?.label).toBe('Tamaño');
    expect(translateSchema(schema, 'fr').fields[1].children?.[0].props?.label).toBe('Remarque');
    // What isn't translated is as written, and the original is unchanged.
    expect(translateSchema(schema, 'fr').fields[0]).toBe(schema.fields[0]);
    expect(schema.fields[0].props?.label).toBe('Size');
  });

  it('gives back the very schema when nothing is translated', () => {
    expect(translateSchema(schema, 'de')).toBe(schema);
    const plain: FormSchema = { id: 'p', version: '1', fields: [{ id: 'a', type: 'choice', props: { label: 'A' } }] };
    expect(translateSchema(plain, 'es')).toBe(plain);
  });
});

describe('a translated form', () => {
  it('shows the field’s text in the form’s language, and its own messages', async () => {
    const ref = createRef<FormHandle>();
    render(<KraftForm schema={schema} locale="es" formRef={ref} />);
    expect(screen.getByLabelText('Talla')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Pequeña' })).toBeTruthy();
    await act(async () => {
      await ref.current!.submit().catch(() => undefined);
    });
    expect(screen.getByRole('alert').textContent).toBe('Elija una talla');
  });

  it('falls back to the text as written in a language it has no entry for', () => {
    render(<KraftForm schema={schema} locale="de" />);
    expect(screen.getByLabelText('Size')).toBeTruthy();
  });

  it('is translated in a server’s render, from the first paint', () => {
    const html = renderToString(<KraftForm schema={schema} locale="es" />);
    expect(html).toContain('Talla');
    expect(html).toContain('Pequeña');
    expect(html).not.toContain('>Size<');
  });
});

describe('schema.json', () => {
  const document = JSON.parse(readFileSync(join(__dirname, '..', '..', 'schema.json'), 'utf8'));
  const validate = new Ajv({ allErrors: true }).compile(document);

  it('accepts translations on fields and settings', () => {
    expect(validate(schema), JSON.stringify(validate.errors)).toBe(true);
  });

  it('is accepted by validateSchema too', () => {
    expect(validateSchema(schema).issues.filter((i) => /translation/i.test(i.path + i.message))).toEqual([]);
  });

  it('refuses an option label or message that isn’t text', () => {
    const bad = { ...schema, fields: [{ id: 'a', type: 'choice', translations: { es: { options: { '1': 2 } } } }] };
    expect(validate(bad)).toBe(false);
  });
});

describe('a controlled document’s details', () => {
  const form: FormSchema = {
    id: 'doc',
    version: '1',
    document: { number: 'QA-12', revision: '3', issued: '2026', header: 'Test record', footer: 'Copy in full only' },
    settings: { translations: { es: { header: 'Registro de ensayo', footer: 'Copiar solo completo' } } },
    fields: [{ id: 'a', name: 'a', type: 'choice', props: { label: 'A' } }],
  };

  it('shows above and below the form, translated with it', () => {
    const { container } = render(<KraftForm schema={form} />);
    expect(container.querySelector('.kwf-document-header')?.textContent).toBe('Test recordDocument no. QA-12 · Revision 3 · Issued 2026');
    expect(container.querySelector('.kwf-document-footer')?.textContent).toBe('Copy in full only');
    cleanup();
    const es = render(<KraftForm schema={form} locale="es-ES" />);
    expect(es.container.querySelector('.kwf-document-title')?.textContent).toBe('Registro de ensayo');
    expect(es.container.querySelector('.kwf-document-footer')?.textContent).toBe('Copiar solo completo');
  });

  it('shows nothing where a form has none', () => {
    const { container } = render(<KraftForm schema={{ id: 'p', version: '1', fields: [] }} />);
    expect(container.querySelector('.kwf-document-header, .kwf-document-footer')).toBeNull();
  });
});
