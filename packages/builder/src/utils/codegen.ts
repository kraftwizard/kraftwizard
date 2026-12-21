import type { FormSchema, FieldDefinition, ValidationRule } from '@kraftwizard/forms-core';
import { getFieldKey, walkFields, walkValueFields, componentRegistry, isInputType, patternProblem, isPatternFlags } from '@kraftwizard/forms-core';

/**
 * Turn a designed schema into code you can paste into a project.
 *
 * "View Code" used to hand back the raw JSON, which the user already had via
 * "Copy form's JSON" — two buttons for one thing, and neither answered the
 * actual question, which is *how do I use this in my app*.
 *
 * The generated component keeps the schema as data rather than expanding each
 * field into JSX. That is deliberate: the schema stays round-trippable, so the
 * output can be pasted back into the designer and edited visually. Expanding
 * to JSX would be a one-way door, which is the trap most form builders fall
 * into.
 */

export type CodeTarget = 'react-tsx' | 'react-jsx' | 'zod' | 'json';

/** Names the generated file imports: a component of the same name would clash. */
const IMPORTED_NAMES = new Set(['KraftForm', 'FormSchema']);

/** A valid JS identifier derived from a form title. */
function toPascalCase(input: string, fallback = 'GeneratedForm'): string {
  const words = input.replace(/[^a-zA-Z0-9\s_-]/g, ' ').split(/[\s_-]+/).filter(Boolean);
  if (!words.length) return fallback;
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  // An identifier cannot start with a digit.
  const valid = /^[0-9]/.test(name) ? `Form${name}` : name;
  // A form titled "Kraft Form" generated `export function KraftForm()`
  // beside `import { KraftForm }` — a file that does not compile.
  return IMPORTED_NAMES.has(valid) ? `${valid}Form` : valid;
}

/**
 * The hosts this schema's `callApi` actions post to. The action is off until
 * its hosts are allowlisted, and the generated app allowlisted none, so the
 * action did nothing there. `self` stands for a relative URL: the page's own
 * host.
 */
function apiHosts(schema: FormSchema): { hosts: string[]; self: boolean } {
  const hosts = new Set<string>();
  let self = false;
  walkFields(schema.fields, (field) => {
    // A schema's actions are `{ type, params }`; the engine's own shape
    // (`handler`, `data`) is what the renderer maps them to.
    for (const list of Object.values(field.actions ?? {})) {
      for (const action of list ?? []) {
        if (action.type !== 'callApi' || typeof action.params?.url !== 'string') continue;
        try {
          hosts.add(new URL(action.params.url).hostname);
        } catch {
          self = true;
        }
      }
    }
  });
  return { hosts: [...hosts].sort(), self };
}

/** `JSON.stringify` with a trailing-comma-free, 2-space indent at a given depth. */
function literal(value: unknown, indent = 2): string {
  return JSON.stringify(value, null, 2)
    .split('\n')
    .map((line, i) => (i === 0 ? line : ' '.repeat(indent) + line))
    .join('\n');
}

/** Every optional package the schema actually needs. */
function requiredPackages(schema: FormSchema): string[] {
  const packages = new Set<string>();
  let usesComputed = false;
  let usesHtml = false;
  let usesMap = false;

  walkFields(schema.fields, (field) => {
    if (field.computed) usesComputed = true;
    if (field.type === 'html' || field.type === 'staticText') usesHtml = true;
    if (field.type === 'googleMap' || field.type === 'map') usesMap = true;
  });

  if (usesComputed) packages.add('@kraftwizard/expressions');
  if (usesHtml) packages.add('@kraftwizard/sanitize-dompurify');
  if (usesMap) packages.add('@react-google-maps/api');
  return [...packages];
}

function installLine(schema: FormSchema): string {
  const extra = requiredPackages(schema);
  return `npm install @kraftwizard/forms-core @kraftwizard/forms-components${extra.length ? ' ' + extra.join(' ') : ''}`;
}

/** The React component, in TypeScript or plain JavaScript. */
function generateReact(schema: FormSchema, typed: boolean, by: string): string {
  const componentName = toPascalCase(schema.title ?? 'Form');
  const extra = requiredPackages(schema);
  const ext = typed ? 'tsx' : 'jsx';

  const imports = [
    `import { KraftForm } from '@kraftwizard/forms-core';`,
    ...(typed ? [`import type { FormSchema } from '@kraftwizard/forms-core';`] : []),
    `import { registerAllComponents } from '@kraftwizard/forms-components';`,
    ...(extra.includes('@kraftwizard/expressions')
      ? [
          `import { evaluateExpression } from '@kraftwizard/expressions';`,
          `import { setExpressionEvaluator } from '@kraftwizard/forms-core';`,
        ]
      : []),
    ...(extra.includes('@kraftwizard/sanitize-dompurify')
      ? [`import { sanitize } from '@kraftwizard/sanitize-dompurify';`]
      : []),
    ...(extra.includes('@react-google-maps/api')
      ? [`import { registerGoogleMap } from '@kraftwizard/forms-components/google-map';`]
      : []),
    `import '@kraftwizard/forms-components/styles.css';`,
  ].join('\n');

  const setup = [
    'registerAllComponents();',
    ...(extra.includes('@react-google-maps/api') ? ['registerGoogleMap();'] : []),
    ...(extra.includes('@kraftwizard/expressions')
      ? ['setExpressionEvaluator(evaluateExpression);']
      : []),
  ].join('\n');

  const providerProps = extra.includes('@kraftwizard/sanitize-dompurify')
    ? '\n      sanitize={sanitize}'
    : '';

  const submitParam = typed ? '(values: Record<string, unknown>)' : '(values)';

  const api = apiHosts(schema);
  const callsApi = api.hosts.length > 0 || api.self;
  const hostList = [
    ...api.hosts.map((host) => JSON.stringify(host)),
    ...(api.self ? ["...(typeof window === 'undefined' ? [] : [window.location.hostname])"] : []),
  ].join(', ');
  const apiSetup = callsApi
    ? `\n// The hosts this form's \`callApi\` actions post to; the action is off\n// until its hosts are allowed.\nconst apiHosts = [${hostList}];\n`
    : '';
  const apiProp = callsApi ? '\n      allowedApiHosts={apiHosts}' : '';

  return `// ${componentName}.${ext}
// Generated by ${by}.
//
// The schema stays as data rather than expanded into JSX, so this file can be
// pasted back into the designer and edited visually. Names in \`onSubmit\` match
// each field's \`name\`.
'use client';

${imports}

// Registration is idempotent; module scope is the right place for it.
${setup}

${typed ? 'const schema: FormSchema = ' : 'const schema = '}${literal(schema, 0)};
${apiSetup}
export function ${componentName}() {
  return (
    <KraftForm
      schema={schema}${providerProps}${apiProp}
      handlers={{
        onSubmit: async ${submitParam} => {
          await fetch(${JSON.stringify(`/api/${encodeURIComponent(schema.id)}`)}, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(values),
          });
        },
      }}
    />
  );
}

export default ${componentName};
`;
}

/**
 * Whether the form uses `source` as a pattern: it compiles, and it cannot
 * backtrack exponentially — the generated schema runs it on the server, where
 * `^(a+)+$` would tie up the process on one request.
 */
function isValidPattern(source: string): boolean {
  return patternProblem(source) === null;
}

/** How a field's value is shaped, for the rules that apply to it. */
type ValueKind = 'string' | 'number' | 'boolean' | 'array' | 'object' | 'any';

/** Types whose value is a string. */
const STRING_TYPES = new Set([
  'text', 'textarea', 'email', 'password', 'search', 'phone', 'url', 'patternFormat', 'color',
  'signature', 'richtext', 'qrcode', 'time', 'datetime', 'date',
]);

/** Types whose value is a number, or `null` before one is chosen. */
const NUMBER_TYPES = new Set(['number', 'numberFormat', 'slider', 'rating']);

/** The Zod type of the value an option of `field` submits: options keep their type. */
function optionType(field: FieldDefinition): string {
  const options = Array.isArray(field.props?.options) ? (field.props.options as Array<{ value?: unknown }>) : [];
  const kinds = new Set(options.map((option) => typeof option?.value));
  const types = [...kinds].filter((kind) => kind === 'string' || kind === 'number' || kind === 'boolean');
  if (types.length === 0) return 'z.string()';
  if (types.length === 1) return `z.${types[0]}()`;
  return `z.union([${types.map((kind) => `z.${kind}()`).join(', ')}])`;
}

/**
 * The Zod type of the value a field submits, before its rules: derived from
 * the registered type, as the store seeds and submits it. The switch matched
 * `multiSelect` and `dateTime`, which nothing registers, and sent a slider,
 * range, date range, file, matrix, table and repeater to a string or number.
 */
function valueType(field: FieldDefinition, itemShape: (fields: FieldDefinition[]) => string): [string, ValueKind] {
  if (STRING_TYPES.has(field.type)) return ['z.string()', 'string'];
  if (NUMBER_TYPES.has(field.type)) return ['z.number()', 'number'];
  switch (field.type) {
    case 'checkbox':
    case 'switch':
      return ['z.boolean()', 'boolean'];
    case 'select':
    case 'radio':
    case 'autocomplete':
      return [optionType(field), 'any'];
    case 'multiselect':
    case 'checkboxGroup':
      return [`z.array(${optionType(field)})`, 'array'];
    case 'tags':
      return ['z.array(z.string())', 'array'];
    case 'range':
      return ['z.object({ min: z.number(), max: z.number() })', 'object'];
    case 'dateRange':
      return ['z.object({ start: z.string(), end: z.string() })', 'object'];
    case 'file':
      return ['z.array(z.object({ name: z.string(), size: z.number(), type: z.string() }).passthrough())', 'array'];
    case 'matrix':
      return ['z.record(z.string(), z.unknown())', 'object'];
    case 'table':
      return ['z.array(z.record(z.string(), z.unknown()))', 'array'];
    case 'repeater':
      return [`z.array(${itemShape(field.children ?? [])})`, 'array'];
    case 'googleMap':
    case 'map':
      return ['z.object({ lat: z.number(), lng: z.number(), address: z.string().optional() })', 'object'];
    default:
      // A type this generator does not know: its shape is the component's.
      return ['z.unknown()', 'any'];
  }
}

/**
 * Map a field and its rules onto a Zod type.
 *
 * An optional field takes what the form submits when it is left alone: the
 * store sends '' for a blank text field and null for a blank number, and
 * `.optional()` alone answered 400 to a blank optional email. A required
 * consent box must be ticked: `z.boolean()` accepted false.
 */
function zodChain(field: FieldDefinition, rules: ValidationRule[], itemShape: (fields: FieldDefinition[]) => string): string {
  const isRequired = rules.some((r) => r.type === 'required') || field.props?.required === true;
  const [base, kind] = valueType(field, itemShape);

  // Every schema value is written as data — a JSON string or a finite number
  // — never into the code itself. A pattern went into a regex literal as it
  // stood and the form id into a quoted URL: `^\d{2}/\d{2}$` broke the file,
  // an empty pattern became a comment, and a quote let a schema write code
  // into the customer's component or server-side Zod file.
  const message = (rule: ValidationRule) => (rule.message ? `, ${JSON.stringify(rule.message)}` : '');
  const limit = (rule: ValidationRule) => {
    const n = Number(rule.value);
    return rule.value !== '' && rule.value !== null && Number.isFinite(n) ? n : null;
  };

  if (kind === 'boolean' && isRequired) {
    const required = rules.find((r) => r.type === 'required');
    return `z.literal(true${required?.message ? `, { message: ${JSON.stringify(required.message)} }` : ''})`;
  }

  const parts: string[] = [base];
  let formatted = false;
  for (const rule of rules) {
    switch (rule.type) {
      case 'email':
        if (kind !== 'string') break;
        parts.push(`.email(${rule.message ? JSON.stringify(rule.message) : ''})`);
        formatted = true;
        break;
      case 'url':
        if (kind !== 'string') break;
        parts.push(`.url(${rule.message ? JSON.stringify(rule.message) : ''})`);
        formatted = true;
        break;
      case 'minLength':
      case 'min': {
        const n = limit(rule);
        if (n === null || (rule.type === 'min') !== (kind === 'number') || kind === 'object' || kind === 'any') break;
        parts.push(`.min(${n}${message(rule)})`);
        formatted = true;
        break;
      }
      case 'maxLength':
      case 'max': {
        const n = limit(rule);
        if (n === null || (rule.type === 'max') !== (kind === 'number') || kind === 'object' || kind === 'any') break;
        parts.push(`.max(${n}${message(rule)})`);
        break;
      }
      case 'pattern': {
        // An empty, invalid or unsafe pattern checks nothing in the form either.
        const source = typeof rule.value === 'string' ? rule.value : '';
        const flags = typeof rule.flags === 'string' ? rule.flags : '';
        if (kind !== 'string' || !source || !isValidPattern(source) || !isPatternFlags(flags)) break;
        // Anchored as the form anchors it: the whole value must match.
        const args = [JSON.stringify(`^(?:${source})$`), ...(flags ? [JSON.stringify(flags)] : [])].join(', ');
        parts.push(`.regex(new RegExp(${args})${message(rule)})`);
        formatted = true;
        break;
      }
      case 'required':
        // For a string or a list, "required" means not empty.
        if (kind === 'string' || kind === 'array') parts.push(`.min(1${message(rule)})`);
        break;
      default:
        break;
    }
  }

  if (isRequired) return parts.join('');
  // Left alone, the field is submitted blank: '' for text, null for a number
  // or an object-valued field — or not at all.
  if (kind === 'string' && formatted) return `${parts.join('')}.or(z.literal('')).optional()`;
  if (kind === 'number' || kind === 'object' || kind === 'any') return `${parts.join('')}.nullable().optional()`;
  return `${parts.join('')}.optional()`;
}

/**
 * A Zod schema matching the designed validation.
 *
 * This is the server-side half of the round trip: the designer produces the
 * client form and the schema to validate its payload with, so the two cannot
 * drift. A field hidden by a condition is still emitted as optional, because
 * whether it was visible is a client-side fact the server cannot verify.
 */
function generateZod(schema: FormSchema, by: string): string {
  /**
   * The entries for a list of fields: its value fields, keyed by name. A
   * repeater's template is its items' shape, not top-level keys, which is
   * what walking every node made it.
   */
  const entries = (fields: FieldDefinition[], indent: string): string[] => {
    const lines: string[] = [];
    walkValueFields(fields, componentRegistry, (field) => {
      const descriptor = componentRegistry.get(field.type);
      if (!isInputType(descriptor)) return;

      const key = getFieldKey(field);
      // A type's own checks count — an email field checks the address —
      // unless the field states the same rule itself.
      const props = { ...descriptor?.defaultProps, ...field.props };
      const own = field.validation ?? [];
      const implied = (descriptor?.impliedRules?.(props) ?? []).filter((rule) => !own.some((r) => r.type === rule.type));
      const rules = [...implied, ...own];
      const hidden = (field.conditions?.length ?? 0) > 0;

      let entry = `${indent}${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${zodChain(field, rules, itemShape)}`;
      if (hidden && !entry.endsWith('.optional()')) entry += '.optional()';
      lines.push(`${entry},${hidden ? ' // conditional — optional server-side' : ''}`);
    });
    return lines;
  };
  const itemShape = (fields: FieldDefinition[]) => `z.object({ ${entries(fields, '').join(' ')} })`;
  const lines = entries(schema.fields, '  ');

  const name = toPascalCase(schema.title ?? 'Form');

  return `// ${name}.schema.ts
// Generated by ${by} — validate the submitted payload with this.
//
// Keys match each field's \`name\`, so this parses what the form posts directly.
import { z } from 'zod';

export const ${name.charAt(0).toLowerCase() + name.slice(1)}Schema = z.object({
${lines.join('\n')}
});

export type ${name}Values = z.infer<typeof ${name.charAt(0).toLowerCase() + name.slice(1)}Schema>;
`;
}

export interface GenerateCodeOptions {
  /**
   * Name KraftWizard in the file's header comment; `true` by default. The
   * designer passes `false` when licensed, as it then shows no branding.
   */
  branded?: boolean;
}

/** Generate code for a target. */
export function generateCode(schema: FormSchema, target: CodeTarget, options: GenerateCodeOptions = {}): string {
  const by = options.branded === false ? 'the form designer' : 'the KraftWizard designer';
  switch (target) {
    case 'react-tsx':
      return generateReact(schema, true, by);
    case 'react-jsx':
      return generateReact(schema, false, by);
    case 'zod':
      return generateZod(schema, by);
    case 'json':
      return JSON.stringify(schema, null, 2);
  }
}

/** Filename a generated file should be saved under. */
export function codeFilename(schema: FormSchema, target: CodeTarget): string {
  const name = toPascalCase(schema.title ?? 'Form');
  switch (target) {
    case 'react-tsx':
      return `${name}.tsx`;
    case 'react-jsx':
      return `${name}.jsx`;
    case 'zod':
      return `${name}.schema.ts`;
    case 'json':
      return `${schema.id || 'form'}.json`;
  }
}

/**
 * The install command for what a target's code imports: the form packages
 * for the React targets, `zod` for the Zod schema (which it was not given).
 */
export function installCommand(schema: FormSchema, target: CodeTarget = 'react-tsx'): string {
  return target === 'zod' ? 'npm install zod' : installLine(schema);
}

/**
 * The schema inside text pasted back into the designer: JSON as it is, or
 * the schema of a generated React file. The generated file says it can be
 * pasted back, and it could not — only JSON was accepted.
 */
export function schemaFromPastedText(text: string): string {
  const trimmed = text.trim();
  if (trimmed.startsWith('{')) return trimmed;
  const match = /const schema(?::\s*FormSchema)?\s*=\s*(\{[\s\S]*?\n\});/.exec(trimmed);
  return match ? match[1] : trimmed;
}
