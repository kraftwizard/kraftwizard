import { describe, it, expect, beforeAll } from 'vitest';
import { registerAllComponents } from '@kraftwizard/forms-components';
import { generateCode, codeFilename, installCommand } from './codegen';
import { templates } from '../templates';
import type { FormSchema } from '@kraftwizard/forms-core';
import ts from 'typescript';

/**
 * Code generation.
 *
 * The property that matters is that the output is *usable*: it compiles, it
 * imports only packages the schema actually needs, and the Zod schema parses
 * exactly what the form posts. A generator that emits plausible-looking code
 * with a wrong import is worse than none.
 */

beforeAll(() => registerAllComponents());

/** What TypeScript cannot parse in a generated file. */
const syntaxErrors = (code: string, jsx: boolean) =>
  ts.transpileModule(code, {
    reportDiagnostics: true,
    compilerOptions: {
      ...(jsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2020,
    },
    fileName: jsx ? 'form.tsx' : 'schema.ts',
  }).diagnostics?.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')) ?? [];

const schema: FormSchema = {
  id: 'contact',
  version: '1.0.0',
  title: 'Contact us',
  settings: {},
  fields: [
    {
      id: 'f1',
      name: 'email',
      type: 'email',
      props: { label: 'Email', required: true },
      validation: [
        { type: 'required', message: 'Email is required' },
        { type: 'email', message: 'Invalid email' },
      ],
    },
    {
      id: 'f2',
      name: 'age',
      type: 'number',
      props: { label: 'Age' },
      validation: [{ type: 'min', value: 18, message: 'Must be 18+' }],
    },
    { id: 'f3', name: 'subscribe', type: 'checkbox', props: { label: 'Subscribe' } },
    { id: 'f4', type: 'heading', props: { label: 'Not a field' } },
    { id: 'f5', type: 'button', props: { label: 'Send', buttonType: 'submit' } },
  ],
};

describe('React output', () => {
  // Generated inside each test, not at describe scope: describe bodies run
  // during collection, before `beforeAll` registers the components — so a
  // module-scope call sees an empty registry.
  const tsx = () => generateCode(schema, 'react-tsx');

  it('names the component from the form title', () => {
    expect(tsx()).toContain('export function ContactUs()');
    expect(codeFilename(schema, 'react-tsx')).toBe('ContactUs.tsx');
  });

  it('carries the "use client" directive', () => {
    // Every component in this library is client-side; without it the snippet
    // fails immediately in a Next.js App Router project.
    expect(tsx().split('\n').some((l) => l.trim() === "'use client';")).toBe(true);
  });

  it('registers components and imports the stylesheet', () => {
    expect(tsx()).toContain('registerAllComponents();');
    expect(tsx()).toContain("import '@kraftwizard/forms-components/styles.css';");
  });

  it('embeds the schema as data rather than expanding it to JSX', () => {
    // Keeping it as data is what makes the output round-trippable back into
    // the designer.
    expect(tsx()).toContain('const schema: FormSchema =');
    expect(tsx()).toContain('"name": "email"');
  });

  it('omits type annotations in the JSX variant', () => {
    const jsx = generateCode(schema, 'react-jsx');
    expect(jsx).not.toContain(': FormSchema');
    expect(jsx).not.toContain('values: Record<string, unknown>');
    expect(codeFilename(schema, 'react-jsx')).toBe('ContactUs.jsx');
  });

  it('produces a valid identifier from an awkward title', () => {
    const odd = generateCode({ ...schema, title: '2026 — Résumé!' }, 'react-tsx');
    // A component name cannot start with a digit.
    expect(odd).toMatch(/export function Form2026\w*\(\)/);
  });
});

describe('install command', () => {
  it('lists only the base packages for a plain form', () => {
    expect(installCommand(schema)).toBe('npm install @kraftwizard/forms-core @kraftwizard/forms-components');
  });

  it('adds the expression package only when a computed field exists', () => {
    const computed: FormSchema = {
      ...schema,
      fields: [
        ...schema.fields,
        { id: 'c', name: 'total', type: 'number', computed: { expression: 'age * 2' } },
      ],
    };
    expect(installCommand(computed)).toContain('@kraftwizard/expressions');
    expect(generateCode(computed, 'react-tsx')).toContain('setExpressionEvaluator(evaluateExpression)');
  });

  it('adds the sanitizer only when a field renders HTML', () => {
    const html: FormSchema = {
      ...schema,
      fields: [...schema.fields, { id: 'h', type: 'html', props: { content: '<p>hi</p>' } }],
    };
    expect(installCommand(html)).toContain('@kraftwizard/sanitize-dompurify');
    expect(generateCode(html, 'react-tsx')).toContain('sanitize={sanitize}');
  });

  it('adds the maps peer and the subpath registration only when a map exists', () => {
    const map: FormSchema = {
      ...schema,
      fields: [...schema.fields, { id: 'm', name: 'where', type: 'googleMap' }],
    };
    expect(installCommand(map)).toContain('@react-google-maps/api');
    expect(generateCode(map, 'react-tsx')).toContain('registerGoogleMap()');
  });
});

describe('Zod output', () => {
  const zod = () => generateCode(schema, 'zod');

  it('leaves out a pattern that could backtrack exponentially (SEC-05)', () => {
    // The generated schema runs on the server, where `^(a+)+$` on one request
    // would tie up the process; the form does not use such a pattern either.
    const code = generateCode(
      {
        id: 'p',
        version: '1',
        fields: [
          { id: 'a', name: 'risky', type: 'text', validation: [{ type: 'pattern', value: '^(a+)+$' }] },
          { id: 'b', name: 'zip', type: 'text', validation: [{ type: 'pattern', value: '^\\d{5}$' }] },
        ],
      },
      'zod'
    );
    expect(code).not.toContain('(a+)+');
    expect(code).toContain('.regex(new RegExp("^(?:^\\\\d{5}$)$")');
  });

  it('anchors a pattern as the form does, with its flags (CORE-24)', () => {
    const code = generateCode(
      {
        id: 'p',
        version: '1',
        fields: [
          { id: 'a', name: 'zip', type: 'text', validation: [{ type: 'pattern', value: '[0-9]{5}' }] },
          { id: 'b', name: 'code', type: 'text', validation: [{ type: 'pattern', value: '[a-z]+', flags: 'i' }] },
          { id: 'c', name: 'odd', type: 'text', validation: [{ type: 'pattern', value: 'x', flags: 'g' }] },
        ],
      },
      'zod'
    );
    expect(code).toContain('.regex(new RegExp("^(?:[0-9]{5})$")');
    expect(code).toContain('.regex(new RegExp("^(?:[a-z]+)$", "i")');
    // A flag the form does not accept means the form does not use the pattern.
    expect(code).not.toContain('"x"');
  });

  it('keys the schema by field name', () => {
    expect(zod()).toContain('email:');
    expect(zod()).toContain('age:');
    // So the generated validator parses exactly what the form posts.
    expect(zod()).not.toContain('f1:');
  });

  it('skips non-input fields', () => {
    // A heading and a button hold no value; validating them would reject every
    // legitimate payload.
    expect(zod()).not.toMatch(/\bf4\b|\bf5\b/);
  });

  it('maps types', () => {
    expect(zod()).toMatch(/age: z\.number\(\)/);
    expect(zod()).toMatch(/subscribe: z\.boolean\(\)/);
    expect(zod()).toMatch(/email: z\.string\(\)/);
  });

  it('maps the registered multiselect type to a list', () => {
    // Only the misspelled `multiSelect` was matched, which nothing registers.
    const multi: FormSchema = {
      ...schema,
      fields: [{ id: 'm', name: 'sessions', type: 'multiselect', props: { label: 'Sessions' } }],
    };
    expect(generateCode(multi, 'zod')).toMatch(/sessions: z\.array\(z\.string\(\)\)/);
  });

  it('carries validation rules across with their messages', () => {
    expect(zod()).toContain('.email("Invalid email")');
    expect(zod()).toContain('.min(18, "Must be 18+")');
  });

  it('marks an unvalidated field optional', () => {
    expect(zod()).toMatch(/subscribe: z\.boolean\(\)\.optional\(\)/);
  });

  it('marks a conditional field optional and says why', () => {
    const conditional: FormSchema = {
      ...schema,
      fields: [
        ...schema.fields,
        {
          id: 'x',
          name: 'reason',
          type: 'text',
          validation: [{ type: 'required', message: 'Required' }],
          conditions: [{ when: { field: 'age', operator: 'lt', value: 18 }, then: { action: 'show' } }],
        },
      ],
    };
    const out = generateCode(conditional, 'zod');
    // Whether it was visible is a client-side fact the server cannot verify.
    expect(out).toMatch(/reason:.*\.optional\(\).*conditional/);
  });

  it('exports an inferred value type', () => {
    expect(zod()).toContain('export type ContactUsValues = z.infer<');
  });
});

// Type-checks each template's generated code with the TypeScript compiler.
describe('every shipped template generates cleanly', { timeout: 30_000 }, () => {
  for (const template of templates) {
    it(`${template.id}`, () => {
      for (const target of ['react-tsx', 'react-jsx', 'zod', 'json'] as const) {
        const out = generateCode(template.schema, target);
        expect(out.length).toBeGreaterThan(50);
        expect(out).not.toContain('undefined');
        if (target !== 'json') expect(syntaxErrors(out, target !== 'zod'), target).toEqual([]);
      }
    });
  }
});

describe('generated code from any schema compiles and runs nothing of the schema’s (BLD-12)', () => {
  // A pattern was written into a regex literal as it stood and the schema id
  // into a quoted URL: ^\d{2}/\d{2}$ gave five syntax errors, an empty
  // pattern a comment (//), and a quote in either let a schema write code
  // into the customer's component or server-side Zod file.
  const awkward: FormSchema = {
    id: "x'); globalThis.injected = true; ('",
    version: '1',
    title: 'Awkward',
    fields: [
      { id: 'd', name: 'date', type: 'text', validation: [{ type: 'pattern', value: '^\\d{2}/\\d{2}$' }] },
      { id: 'e', name: 'blank', type: 'text', validation: [{ type: 'pattern', value: '' }, { type: 'min', value: 'many' }] },
      { id: 'q', name: 'quote', type: 'text', validation: [{ type: 'pattern', value: "/); globalThis.injected = true; (/" }] },
      { id: 'b', name: 'broken', type: 'text', validation: [{ type: 'pattern', value: '[' }] },
    ],
  };

  it.each([
    ['react-tsx', true],
    ['react-jsx', true],
    ['zod', false],
  ] as const)('%s has no syntax errors', (target, jsx) => {
    expect(syntaxErrors(generateCode(awkward, target), jsx)).toEqual([]);
  });

  it('keeps patterns and the id as data', () => {
    const zod = generateCode(awkward, 'zod');
    expect(zod).toContain('.regex(new RegExp("^(?:^\\\\d{2}/\\\\d{2}$)$"))');
    expect(zod).not.toMatch(/^\s*globalThis\.injected/m);
    expect(zod).not.toContain('.regex(//');
    // An empty or invalid pattern, or a non-numeric limit, is no rule at all.
    expect(zod).toMatch(/blank: z\.string\(\)\.optional\(\)/);
    expect(zod).toMatch(/broken: z\.string\(\)\.optional\(\)/);

    const tsx = generateCode(awkward, 'react-tsx');
    expect(tsx).toContain(`fetch(${JSON.stringify('/api/' + encodeURIComponent(awkward.id))}`);
    expect(tsx).not.toMatch(/fetch\('\/api\/x'\)/);
  });

  it('runs no code from the schema when the Zod file is evaluated', () => {
    const js = ts.transpileModule(generateCode(awkward, 'zod'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText;
    const chain = new Proxy(() => chain, { get: () => chain, apply: () => chain }) as unknown;
    const g = globalThis as { injected?: boolean };
    delete g.injected;
    new Function('require', 'exports', js)(() => ({ z: chain }), {});
    expect(g.injected).toBeUndefined();
  });
});

describe('generated code that works as given (BLD-37)', () => {
  const schemaOf = (extra: Partial<FormSchema>): FormSchema => ({ id: 'f', version: '1', fields: [], ...extra });

  it('names the component apart from what the file imports', () => {
    // "Kraft Form" generated `export function KraftForm()` beside `import { KraftForm }`.
    const code = generateCode(schemaOf({ title: 'Kraft Form' }), 'react-tsx');
    expect(code).toContain('export function KraftFormForm()');
    expect(codeFilename(schemaOf({ title: 'Kraft Form' }), 'react-tsx')).toBe('KraftFormForm.tsx');
  });

  it('can be pasted back into the designer', async () => {
    const { default: useBuilderStore } = await import('../store');
    const schema = schemaOf({ id: 'round-trip', title: 'Round trip', fields: [{ id: 'n', name: 'name', type: 'text', props: { label: 'Name' } }] });
    useBuilderStore.getState().importSchema(generateCode(schema, 'react-tsx'));
    expect(useBuilderStore.getState().schema).toMatchObject({ id: 'round-trip', title: 'Round trip' });
  });

  it('tells the Zod target to install zod', () => {
    expect(installCommand(schemaOf({}), 'zod')).toBe('npm install zod');
  });

  it('allows the hosts its callApi actions post to', () => {
    const code = generateCode(
      schemaOf({
        fields: [
          {
            id: 'e',
            name: 'email',
            type: 'email',
            actions: { onBlur: [{ type: 'callApi', params: { url: 'https://api.example.com/check' } }] },
          },
        ],
      }),
      'react-tsx'
    );
    expect(code).toContain('const apiHosts = ["api.example.com"];');
    expect(code).toContain('allowedApiHosts={apiHosts}');
  });
});
