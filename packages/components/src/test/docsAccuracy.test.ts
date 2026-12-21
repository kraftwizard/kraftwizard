import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { builtInDescriptors } from '../register';

/**
 * Keeps the documentation's factual claims tied to the code.
 *
 * "65 field types" appeared on the pricing page and in two doc sections while
 * the registry held 64 — the sort of number that is right when written and
 * silently wrong after the next commit. Asserting it here means adding a field
 * type fails the build until the copy is updated, rather than shipping a
 * pricing page that overstates the product.
 */

const ROOT = resolve(__dirname, '../../../..');

const SOURCES = [
  'packages/demo/src/app/docs/sections.tsx',
  'packages/demo/src/app/pricing/page.tsx',
  'packages/demo/src/app/page.tsx',
  'packages/demo/src/app/layout.tsx',
  'README.md',
  'packages/components/README.md',
  'packages/components/package.json',
];

const readIfPresent = (relative: string) => {
  const path = resolve(ROOT, relative);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};

describe('documented field-type counts match the registry', () => {
  const actual = builtInDescriptors.length;

  it.each(SOURCES.map((s) => [s] as const))('%s quotes the real count', (source) => {
    const content = readIfPresent(source);
    if (content === null) return; // file moved; other suites will catch that

    // Any "<n> field types" / "<n> pre-built components" style claim, and a
    // count typed into a stat or comparison row (DOC-06): `{ value: '65',
    // label: 'Field types' }` and `kraftwizard: '65'` slipped past the first.
    const claims = [
      ...content.matchAll(/(?<!\w)(\d+)\+?\s+(?:pre-built\s+|accessible\s+(?:React\s+)?(?:form\s+)?)?(?:field types|components|form components)/gi),
      ...content.matchAll(/value: '(\d+)', label: 'Field types'/g),
      ...content.matchAll(/Field types[^\n]*?kraftwizard: '(\d+)'/g),
    ].map((m) => Number(m[1]));

    for (const claimed of claims) {
      expect(
        claimed,
        `${source} claims ${claimed} field types but the registry has ${actual}`
      ).toBe(actual);
    }
  });
});

describe('the documented FieldDefinition matches the real one', () => {
  const docs = readIfPresent('packages/demo/src/app/docs/sections.tsx') ?? '';

  it('documents the keys that decide behaviour', () => {
    // `name` sets the submitted key and `computed` drives derived values;
    // omitting either sends readers down a path that silently misbehaves.
    for (const key of ['name', 'computed', 'actions', 'validation', 'conditions', 'children']) {
      expect(docs, `FieldDefinition reference omits \`${key}\``).toMatch(
        new RegExp(`${key}\\??:`)
      );
    }
  });

  it('tells readers that label lives in props', () => {
    // A label set beside `type` is ignored by every component.
    expect(docs).toMatch(/label.*lives in|label.*props|props.*label/i);
  });
});

describe('the quick start actually works when copied', () => {
  const docs = readIfPresent('packages/demo/src/app/docs/sections.tsx') ?? '';

  it('gives its submit button a buttonType', () => {
    // A `button` field without `buttonType: 'submit'` renders and does nothing,
    // which made the first example on the site a form that could not be sent.
    const buttons = [...docs.matchAll(/type: 'button'[\s\S]{0,220}?\}/g)].map((m) => m[0]);
    expect(buttons.length, 'no button example found in the docs').toBeGreaterThan(0);

    const submitters = buttons.filter((b) => /buttonType:\s*'submit'/.test(b));
    expect(
      submitters.length,
      'no documented button submits the form; readers copy a dead button'
    ).toBeGreaterThan(0);
  });
});

describe('setup steps a feature cannot work without are documented', () => {
  const docs = readIfPresent('packages/demo/src/app/docs/sections.tsx') ?? '';

  it('explains that computed fields need an evaluator installed', () => {
    // Core ships no parser, so a computed field is inert until this is called.
    expect(docs, 'computed fields are documented without `setExpressionEvaluator`').toMatch(
      /setExpressionEvaluator/
    );
  });

  it('documents the column grid', () => {
    // Without `columnSpan` there is no way to put two fields on one row, and
    // it was absent from every page.
    expect(docs, '`columnSpan` is undocumented').toMatch(/columnSpan/);
  });
});

describe('the documented API exists (DOC-01)', () => {
  // The docs taught props KraftWizard does not have (`onError`, `onValidate`,
  // `values`, `readOnly`), validators returning `true` for valid — which the
  // real contract reads as an error message — a `showNotification` actions
  // never get, and `schema.localization` with `{ $t }` labels, which crash a
  // form when rendered. Readers copy these.
  const DOCS = [
    'packages/demo/src/app/docs/sections.tsx',
    'packages/demo/src/app/page.tsx',
    'README.md',
    'packages/core/README.md',
    'packages/components/README.md',
    'packages/builder/README.md',
  ];
  const KRAFTFORM_PROPS = new Set([
    'schema', 'initialValues', 'handlers', 'theme', 'colorScheme', 'locale', 'debug', 'sanitize',
    'actions', 'allowedApiHosts', 'className', 'asForm', 'key', 'rootClassName',
    // A validated-values handler since CORE-19; the handle since CORE-20.
    'onSubmit', 'formRef',
    // The style nonce, the default Submit button and content beside the fields.
    'nonce', 'submitLabel', 'beforeFields', 'afterFields',
    // How long an unfinished response waits for the respondent to pause.
    'partialDebounceMs',
  ]);

  /** `text` with the contents of every `{…}` emptied, so only top-level attributes remain. */
  const flatten = (text: string) => {
    let depth = 0;
    let out = '';
    for (const ch of text) {
      if (ch === '{') depth += 1;
      if (depth === 0) out += ch;
      if (ch === '}') depth -= 1;
    }
    return out;
  };

  /** Each `<KraftForm …>` opening tag, attributes and all. */
  const kraftFormTags = (content: string) => {
    const tags: string[] = [];
    for (const match of content.matchAll(/<KraftForm\b/g)) {
      let depth = 0;
      let end = match.index!;
      for (; end < content.length; end++) {
        const ch = content[end];
        if (ch === '{') depth += 1;
        else if (ch === '}') depth -= 1;
        else if (ch === '>' && depth === 0) break;
      }
      tags.push(content.slice(match.index!, end + 1));
    }
    return tags;
  };

  it.each(DOCS.map((d) => [d] as const))('%s passes KraftWizard only props it has', (source) => {
    const content = readIfPresent(source);
    if (content === null) return;
    const wrong = kraftFormTags(content).flatMap((tag) =>
      [...flatten(tag).matchAll(/\s([A-Za-z]+)=/g)]
        .map((m) => m[1])
        .filter((prop) => !KRAFTFORM_PROPS.has(prop))
        .map((prop) => `${prop} in ${tag.replace(/\s+/g, ' ').slice(0, 80)}`)
    );
    expect(wrong).toEqual([]);
  });

  it.each(DOCS.map((d) => [d] as const))('%s uses no API that does not exist', (source) => {
    const content = readIfPresent(source);
    if (content === null) return;
    for (const [pattern, why] of [
      [/showNotification/, 'actions get no showNotification'],
      [/\blocalization:/, 'schemas have no localization key'],
      [/\{\s*\$t:/, 'labels are strings; { $t } objects crash the form'],
      [/onValidate/, 'there is no onValidate'],
    ] as const) {
      expect(content, `${source}: ${why}`).not.toMatch(pattern);
    }
  });

  it.each(DOCS.map((d) => [d] as const))('%s writes validators to the real contract', (source) => {
    const content = readIfPresent(source);
    if (content === null) return;
    // (value, rule, values) => message | undefined
    for (const match of content.matchAll(/registerValidator\(\s*'[^']+',\s*(?:async\s*)?\(([^)]*)\)/g)) {
      const params = match[1].split(',').map((p) => p.trim().replace(/[:=].*$/, '')).filter(Boolean);
      expect(params, `${source}: ${match[0]}`).toEqual(['value', 'rule', 'values'].slice(0, params.length));
    }
  });

  it('names only the themes that ship', () => {
    const shipped = [
      ...(readIfPresent('packages/themes/src/index.ts') ?? '').matchAll(/(\w+): '@kraftwizard\/forms-themes\//g),
    ].map((m) => m[1]);
    expect(shipped.length).toBeGreaterThan(0);
    for (const source of DOCS) {
      for (const match of (readIfPresent(source) ?? '').matchAll(/theme="(\w+)"/g)) {
        expect(shipped, `${source}: theme="${match[1]}"`).toContain(match[1]);
      }
    }
  });
});

describe('the components README’s type table (DOC-05)', () => {
  it('lists exactly the registered types, spelled as registered', () => {
    // It said `richText`, `multiSelect`, `dateTime` and `accordion`; lookups are
    // case-sensitive, so a copied schema rendered "Unknown field type".
    const readme = readIfPresent('packages/components/README.md')!;
    const table = readme.slice(readme.indexOf('| Category | Types |'), readme.indexOf('\n\n', readme.indexOf('| Category | Types |')));
    const listed = [...table.matchAll(/`([a-zA-Z]+)`/g)].map((m) => m[1]).sort();
    expect(listed).toEqual(builtInDescriptors.map((d) => d.type).sort());
  });

  it('gives custom types a category that exists', () => {
    expect(readIfPresent('CONTRIBUTING.md')).not.toMatch(/category: 'input'/);
  });
});

describe('test counts (DOC-06)', () => {
  it.each(SOURCES.map((s) => [s] as const))('%s quotes none', (source) => {
    // 290, 521, 226 and 230 were all quoted, against 1,628 at the time; a
    // count of tests is wrong by the next commit, and nothing here can check it.
    const content = readIfPresent(source);
    if (content === null) return;
    expect(content).not.toMatch(/\b\d[\d,]*\s+(?:tests|assertions)\b|label: 'Tests passing'/i);
  });
});
