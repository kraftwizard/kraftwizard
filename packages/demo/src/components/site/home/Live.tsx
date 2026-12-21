'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { builtInDescriptors } from '@kraftwizard/forms-components';
import { CodeBlock, type CodeLang, Icon, ICON_NAMES, type IconName } from '@kraftwizard/site-kit';
import { RECIPES } from '../../../data/recipes';
import { sanitize } from '../forms';

const json = (value: unknown) => JSON.stringify(value, null, 2);

/* ---------------- Hero: schema in, form out ---------------- */

export const HERO_JSON = `{
  "id": "signup",
  "version": "1.0.0",
  "fields": [
    {
      "id": "f1",
      "name": "email",
      "type": "email",
      "props": { "label": "Work email", "required": true }
    },
    {
      "id": "f2",
      "name": "plan",
      "type": "select",
      "props": {
        "label": "Plan",
        "options": [
          { "value": "pro", "label": "Pro" },
          { "value": "team", "label": "Team" }
        ]
      }
    }
  ]
}`;

const HERO_SCHEMA = JSON.parse(HERO_JSON) as FormSchema;

/** The hero's rendered form: the schema beside it, through the real renderer. */
export function HeroForm() {
  return <KraftForm schema={HERO_SCHEMA} submitLabel={false} sanitize={sanitize} />;
}

/* ---------------- Components gallery ---------------- */

/** Friendlier sample settings for the gallery than each type's defaults. */
const PRESETS: Record<string, Record<string, unknown>> = {
  text: { label: 'Full name', placeholder: 'Jordan Rivera' },
  textarea: { label: 'Tell us about your project', placeholder: 'A few sentences is plenty…' },
  email: { label: 'Work email', placeholder: 'jordan@northwind.io' },
  number: { label: 'Seats', placeholder: '25' },
  phone: { label: 'Phone', placeholder: '(555) 012-3456' },
  url: { label: 'Website', placeholder: 'northwind.io' },
  password: { label: 'Password', helperText: 'At least 12 characters.' },
  date: { label: 'Preferred start date' },
  time: { label: 'Best time to call' },
  rating: { label: 'How was your onboarding?' },
  file: { label: 'Brand assets', helperText: 'PNG, SVG or PDF up to 10 MB.' },
  signature: { label: 'Signature' },
  color: { label: 'Brand colour' },
};

const CATEGORY_LABEL: Record<string, string> = { field: 'Fields', static: 'Static', structure: 'Structure', template: 'Templates', advanced: 'Advanced' };

/** The kit's icon for each of the registry's icon keys that has no icon of the same name. */
const ICON_FOR: Record<string, IconName> = {
  number: 'hash', email: 'mail', pattern: 'braces', checkbox: 'check-sq', checkboxGroup: 'list-checks', switch: 'toggle',
  autocomplete: 'search', tags: 'tag', multiselect: 'list', date: 'calendar', time: 'clock', datetime: 'calendar-clock',
  dateRange: 'cal-range', slider: 'sliders', range: 'sliders', rating: 'star', color: 'droplet', file: 'upload',
  signature: 'pen', richtext: 'bold', repeater: 'repeat', qrcode: 'qr', button: 'click', reset: 'undo', divider: 'minus',
  label: 'type', alert: 'alert', html: 'code', progress: 'activity', progressCircle: 'loader', tooltip: 'message',
  breadcrumb: 'chev-right', menu: 'menu', placeholder: 'box', tab: 'tabs', wizard: 'steps', wizardStep: 'steps',
  column: 'columns', cell: 'grid', headerCell: 'grid', container: 'box', modal: 'window', slot: 'box', embeddedForm: 'embed',
};

const iconFor = (name = ''): IconName =>
  ICON_FOR[name] ?? ((ICON_NAMES as readonly string[]).includes(name) ? (name as IconName) : 'type');

/**
 * Every component the MIT package registers, each rendered live by the real
 * renderer with the props its descriptor ships, and the JSON for it.
 */
export function Gallery() {
  const list = useMemo(() => builtInDescriptors.filter((d) => d.palette !== false), []);
  const categories = useMemo(
    () => [...new Set(list.map((d) => d.category ?? 'advanced'))].map((id) => ({ id, label: CATEGORY_LABEL[id] ?? id })),
    [list]
  );
  const [category, setCategory] = useState('all');
  const [type, setType] = useState(list.some((d) => d.type === 'rating') ? 'rating' : list[0].type);
  const current = list.find((d) => d.type === type) ?? list[0];
  const field: FieldDefinition = {
    id: 'f1',
    name: 'value',
    type: current.type,
    props: { ...current.defaultProps, ...(current.a11yFixture as Record<string, unknown> | undefined), ...PRESETS[current.type] },
  };
  const shown = list.filter((d) => category === 'all' || (d.category ?? 'advanced') === category);
  return (
    <div className="site-gallery fs-gallery site-reveal">
      <div className="site-gallery-list">
        <div className="site-chipbar" role="group" aria-label="Filter components by category">
          <button type="button" className="kw-chip" aria-pressed={category === 'all'} onClick={() => setCategory('all')}>
            All <span className="kw-n">{list.length}</span>
          </button>
          {categories.map((c) => (
            <button key={c.id} type="button" className="kw-chip" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
              {c.label} <span className="kw-n">{list.filter((d) => (d.category ?? 'advanced') === c.id).length}</span>
            </button>
          ))}
        </div>
        <div className="site-gallery-grid" role="list">
          {shown.map((d) => (
            <div role="listitem" key={d.type}>
              <button type="button" className="site-comp" aria-pressed={d.type === type} onClick={() => setType(d.type)}>
                <i>
                  <Icon name={iconFor(d.icon)} className="kw-i-sm" />
                </i>
                <span>{d.label}</span>
              </button>
            </div>
          ))}
        </div>
      </div>
      <div className="site-gallery-stage">
        <div className="site-gallery-stage-head">
          <div>
            <b>{current.label}</b>
            <br />
            <code>type: &quot;{current.type}&quot;</code>
          </div>
          <span className="kw-badge kw-success kw-dot">axe clean</span>
        </div>
        <div className="site-gallery-preview">
          <div>
            <KraftForm key={current.type} schema={{ id: 'gallery', version: '1.0.0', fields: [field] }} submitLabel={false} sanitize={sanitize} />
          </div>
        </div>
        <div className="site-gallery-code">
          <CodeBlock lang="json" code={json(field)} />
        </div>
      </div>
    </div>
  );
}

/* ---------------- Logic demo ---------------- */

const LOGIC_FIELDS = ['teamSize', 'industry', 'securityNeeds'];
const findFields = (fields: FieldDefinition[]): FieldDefinition[] =>
  fields.flatMap((f) => [...(LOGIC_FIELDS.includes(f.name ?? '') ? [f] : []), ...findFields(f.children ?? [])]);

const LOGIC_SCHEMA: FormSchema = {
  id: 'logic-demo',
  version: '1.0.0',
  fields: findFields(RECIPES.wizard.schema.fields as FieldDefinition[]).map((f) => ({
    ...f,
    props: { ...f.props, required: false, columnSpan: 12 },
    validation: undefined,
  })),
};

/** Pick a team size of 201 or more and the security question appears; the values follow. */
export function LogicDemo() {
  const initial = { teamSize: '51-200' };
  const [values, setValues] = useState<Record<string, unknown>>(initial);
  const shown = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== ''));
  return (
    <>
      <div className="fs-paper">
        <KraftForm
          schema={LOGIC_SCHEMA}
          initialValues={initial}
          submitLabel={false}
          handlers={{ onChange: (next) => setValues(next) }}
        />
      </div>
      <div className="fs-values">
        <CodeBlock lang="json" label="values" copy={false} code={json(shown)} />
      </div>
    </>
  );
}

/* ---------------- Quickstart ---------------- */

const QUICKSTART: { id: string; doc: string; more: string; title: string; lede: string; blocks: [CodeLang, string, string][]; note: string }[] = [
  {
    id: 'install',
    doc: '#install',
    more: 'Install in full',
    title: 'Install',
    lede: 'The renderer and components are MIT. React 18 and 19, TypeScript types included, ESM and CommonJS.',
    blocks: [
      [
        'shell',
        '$ npm i @kraftwizard/forms-core @kraftwizard/forms-components\n\n$ pnpm add @kraftwizard/forms-core @kraftwizard/forms-components\n\n$ yarn add @kraftwizard/forms-core @kraftwizard/forms-components',
        'Terminal',
      ],
    ],
    note: 'The designer is a separate package, @kraftwizard/forms-builder, only needed where people build forms.',
  },
  {
    id: 'render',
    doc: '#render',
    more: 'Rendering forms',
    title: 'Render a form',
    lede: 'Register the components once, then hand <KraftForm> a schema. Submissions come back keyed by your field names.',
    blocks: [
      [
        'tsx',
        `import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';

registerAllComponents();

export function Signup({ schema }) {
  return (
    <KraftForm
      schema={schema}
      handlers={{
        onSubmit: (values) => api.signup(values), // { email: '…', plan: 'pro' }
      }}
    />
  );
}`,
        'Signup.tsx',
      ],
    ],
    note: 'Works in a Next.js App Router server component tree — the bundles carry their own "use client" banner.',
  },
  {
    id: 'embed',
    doc: '#embed',
    more: 'Embedding the builder',
    title: 'Embed the designer',
    lede: 'Mount the builder where your users design forms. You own storage: it hands you JSON on save and never stores anything itself.',
    blocks: [
      [
        'tsx',
        `'use client';
import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export default function FormDesigner({ form }) {
  return (
    <FormBuilder
      initialSchema={form.schema}
      licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE}
      theme="light"
      onSave={(schema) => saveForm(form.id, schema)}
    />
  );
}`,
        'FormDesigner.tsx',
      ],
    ],
    note: 'The builder lays itself out against its own width, not the viewport, so it fits a sidebar, a modal or a full page.',
  },
  {
    id: 'theme',
    doc: '#theming',
    more: 'Theming and dark mode',
    title: 'Theme it',
    lede: 'Start from one of five themes and override tokens. Forms take your brand, not ours.',
    blocks: [
      [
        'css',
        `@import '@kraftwizard/forms-themes/default.css'; /* or dark, material, bootstrap, compact */

/* brand.css; then pass the theme's name to <KraftForm> */
[data-kwf-theme='brand'] {
  --kwf-primary: #0f62fe;
  --kwf-radius: 6px;
  --kwf-font-family: 'Inter', system-ui, sans-serif;
}`,
        'theme.css',
      ],
    ],
    note: 'The stylesheet applies only inside a form, so it never overrides your app’s own utilities.',
  },
  {
    id: 'licence',
    doc: '#licence-keys',
    more: 'Licence keys',
    title: 'Licence key',
    lede: 'Paste your key once. It’s an ECDSA P-256 signature verified against a public key in the package — no network call, works air-gapped.',
    blocks: [['shell', '# .env.local\nNEXT_PUBLIC_KRAFTWIZARD_LICENSE=eyJ2IjoyLCJraWQiOiJhOTI5MTcyODYzM2U3MWFjIiwiY3VzdG9tZXIiOiJPcmJpdCBDUk0iLCJ0aWVyIjoiYnVzaW5lc3MiLCJk…MEUCIQ…', '.env.local']],
    note: 'Without a key the designer still works everywhere. On origins other than localhost it shows an evaluation watermark — it never breaks your build.',
  },
];

/** "Three lines to render a form": vertical tabs over the first steps. */
export function Quickstart() {
  const [selected, setSelected] = useState(QUICKSTART[0].id);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const select = (i: number, focus?: boolean) => {
    const n = (i + QUICKSTART.length) % QUICKSTART.length;
    setSelected(QUICKSTART[n].id);
    if (focus) tabs.current[n]?.focus();
  };
  return (
    <>
      <div
        className="site-docs-nav"
        role="tablist"
        aria-label="Quickstart"
        aria-orientation="vertical"
        onKeyDown={(e) => {
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
          if (step === undefined) return;
          e.preventDefault();
          select(QUICKSTART.findIndex((d) => d.id === selected) + step, true);
        }}
      >
        {QUICKSTART.map((d, i) => (
          <button
            key={d.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            className="site-docs-tab"
            role="tab"
            id={`doc-tab-${d.id}`}
            aria-controls={`doc-${d.id}`}
            aria-selected={d.id === selected}
            tabIndex={d.id === selected ? 0 : -1}
            onClick={() => select(i)}
          >
            <span className="site-n">{i + 1}</span>
            {d.title}
          </button>
        ))}
      </div>
      <div>
        {QUICKSTART.map((d) => (
          <div key={d.id} className="site-docs-panel" role="tabpanel" id={`doc-${d.id}`} aria-labelledby={`doc-tab-${d.id}`} hidden={d.id !== selected}>
            <h3>{d.title}</h3>
            <p>{d.lede}</p>
            {d.blocks.map(([lang, code, label]) => (
              <CodeBlock key={label} lang={lang} label={label} code={code} />
            ))}
            <div className="site-callout">
              <Icon name="info" />
              <span>{d.note}</span>
            </div>
            <p>
              <Link className="kw-btn kw-btn-sm" href={`/docs${d.doc}`}>
                {d.more} <Icon name="arrow-right" className="kw-i-sm" />
              </Link>
            </p>
          </div>
        ))}
      </div>
    </>
  );
}

/* ---------------- FAQ ---------------- */

export function Faq({ items }: { items: [string, React.ReactNode][] }) {
  const [open, setOpen] = useState<Set<number>>(() => new Set([0]));
  return (
    <div className="site-faq site-reveal">
      {items.map(([q, a], i) => {
        const isOpen = open.has(i);
        return (
          <div key={q} className={`site-faq-item${isOpen ? ' is-open' : ''}`}>
            <h3 className="site-faq-q">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`faq-a-${i}`}
                id={`faq-q-${i}`}
                onClick={() =>
                  setOpen((prev) => {
                    const next = new Set(prev);
                    if (next.has(i)) next.delete(i);
                    else next.add(i);
                    return next;
                  })
                }
              >
                {q}
                <Icon name="plus" />
              </button>
            </h3>
            <div className="site-faq-a" id={`faq-a-${i}`} role="region" aria-labelledby={`faq-q-${i}`}>
              <div>
                <p>{a}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
