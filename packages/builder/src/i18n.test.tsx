// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getLocale, registerLocale, type FormSchema } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { FormBuilder } from './FormBuilder';
import { createBuilderStore } from './store';
import { en } from './i18n';
import es from './locales/es';

/**
 * The designer's own interface speaks the host's language (F-10).
 *
 * Every string of the designer was English written into its components: no
 * `locale`, no `messages`, no right-to-left chrome, and the form-language
 * picker offered EN, ES and FR whatever the host had registered.
 */

beforeAll(() => registerAllComponents());
afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const form: FormSchema = {
  id: 'i18n',
  version: '1',
  title: 'Contact',
  fields: [{ id: 'f-name', name: 'name', type: 'text', props: { label: 'Name' } }],
};

const designer = (props: Partial<ComponentProps<typeof FormBuilder>> = {}) =>
  render(<FormBuilder store={createBuilderStore({ autosave: false })} initialSchema={form} {...props} />);

describe('the designer in another language', () => {
  it('loads the Spanish pack and speaks Spanish', async () => {
    designer({ locale: 'es' });
    // The pack loads on its own, apart from the designer.
    expect(await screen.findByRole('button', { name: /Vista previa/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Deshacer' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Buscar componentes' })).toBeInTheDocument();
    // The built-in types' names too.
    expect(screen.getAllByText('Área de texto').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Preview$/ })).toBeNull();
  });

  it('takes the host’s own strings over the shipped ones', () => {
    designer({ messages: { 'tb.preview': 'Try it', 'type.text': 'Short answer' } });
    expect(screen.getByRole('button', { name: /Try it/ })).toBeInTheDocument();
    expect(screen.getAllByText('Short answer').length).toBeGreaterThan(0);
    // Everything else stays English.
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });

  it('takes a pack passed as messages at once, with no wait', () => {
    designer({ locale: 'es', messages: es });
    expect(screen.getByRole('button', { name: /Vista previa/ })).toBeInTheDocument();
  });

  it('lays its chrome out right to left for an RTL language, and the form by its own', () => {
    const { container } = designer({ locale: 'ar' });
    const root = container.querySelector('.kwf-builder')!;
    expect(root).toHaveAttribute('dir', 'rtl');
    expect(root).toHaveAttribute('lang', 'ar');
    // An English form designed in an Arabic designer still reads left to right.
    expect(container.querySelector('.kwf-canvas-form')).toHaveAttribute('dir', 'ltr');
  });

  it('is left to right, and English, by default', () => {
    const { container } = designer();
    expect(container.querySelector('.kwf-builder')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('button', { name: /Preview/ })).toBeInTheDocument();
  });
});

describe('the form-language picker', () => {
  it('offers the languages core has registered, not a fixed EN, ES and FR', () => {
    registerLocale({ ...getLocale('en'), code: 'de-DE', name: 'Deutsch' });
    designer();
    const picker = screen.getByRole('combobox', { name: 'Form language' });
    const offered = within(picker).getAllByRole('option').map((o) => o.getAttribute('value'));
    expect(offered).toEqual(expect.arrayContaining(['en', 'es', 'fr', 'de']));
    expect(picker).toHaveValue('en');
  });

  it('keeps a form’s language the list does not have', () => {
    designer({ initialSchema: { ...form, settings: { locale: 'ja' } } });
    expect(screen.getByRole('combobox', { name: 'Form language' })).toHaveValue('ja');
  });
});

describe('the Spanish pack', () => {
  const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it('has every English string, with the same placeholders', () => {
    const catalogue = es as Record<string, string>;
    const missing = Object.keys(en).filter((key) => !catalogue[key]?.trim());
    expect(missing).toEqual([]);
    // A singular may leave out its count ("el único campo").
    const changed = Object.keys(en).filter((key) => {
      const want = vars(en[key as keyof typeof en]).filter((v) => !(key.endsWith('.one') && v === 'n'));
      const got = vars(catalogue[key]).filter((v) => !(key.endsWith('.one') && v === 'n'));
      return want.join() !== got.join();
    });
    expect(changed).toEqual([]);
  });

  it('is not part of the designer’s own code: it loads apart', () => {
    const source = readFileSync(join(__dirname, 'i18n', 'index.ts'), 'utf8');
    expect(source).toMatch(/import\('\.\.\/locales\/es'\)/);
    expect(source).not.toMatch(/from '\.\.\/locales\/es'/);
  });
});
