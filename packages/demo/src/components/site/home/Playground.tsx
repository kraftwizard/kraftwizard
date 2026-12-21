'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { KraftForm, type FieldDefinition, type FormSchema } from '@kraftwizard/forms-core';
import { CodeBlock, Icon } from '@kraftwizard/site-kit';
import { RECIPES } from '../../../data/recipes';
import { openInBuilder, sanitize } from '../forms';
import '../../../../../builder/src/styles/builder.css';

const FormBuilder = dynamic(() => import('@kraftwizard/forms-builder').then((mod) => ({ default: mod.FormBuilder })), {
  ssr: false,
  loading: () => (
    <div className="site-placeholder" role="status">
      <div>
        <Icon name="layers" />
        <b>Loading the designer…</b>
      </div>
    </div>
  ),
});

type View = 'builder' | 'render' | 'json' | 'react';
const VIEWS: { id: View; label: string; icon: 'layers' | 'eye' | 'braces' | 'code' }[] = [
  { id: 'builder', label: 'Builder', icon: 'layers' },
  { id: 'render', label: 'Rendered form', icon: 'eye' },
  { id: 'json', label: 'Schema JSON', icon: 'braces' },
  { id: 'react', label: 'React code', icon: 'code' },
];

/** Orbit's brand colours: the host app's own buttons take the one picked. */
const SWATCHES = [
  { id: 'default', label: 'KraftWizard default', value: null },
  { id: 'orbit', label: 'Orbit blue', value: '#0f62fe' },
  { id: 'raspberry', label: 'Raspberry', value: '#d0336c' },
  { id: 'ember', label: 'Ember', value: '#ea5a24' },
  { id: 'forest', label: 'Forest', value: '#0d8a6e' },
  { id: 'ink', label: 'Ink', value: '#17151f' },
] as const;

const countFields = (fields: FieldDefinition[] = []): number =>
  fields.reduce((n, f) => n + (f.type === 'wizard' || f.type === 'wizardStep' ? 0 : 1) + countFields(f.children), 0);

const RENDER_CODE = (id: string) => `import { KraftForm } from '@kraftwizard/forms-core';
import { registerAllComponents } from '@kraftwizard/forms-components';
import '@kraftwizard/forms-components/styles.css';
import schema from './${id}.form.json';

registerAllComponents();

export function Onboarding() {
  return (
    <KraftForm
      schema={schema}
      handlers={{
        // values.workEmail, values.teamSize, values.goals …
        onSubmit: (values) => api.onboarding.create(values),
      }}
    />
  );
}`;

const EMBED_CODE = `'use client';
import { FormBuilder } from '@kraftwizard/forms-builder';
import '@kraftwizard/forms-components/styles.css';
import '@kraftwizard/forms-builder/styles.css';

export function OrbitFormDesigner({ form }) {
  return (
    <FormBuilder
      initialSchema={form.schema}
      licenseKey={process.env.NEXT_PUBLIC_KRAFTWIZARD_LICENSE}
      // Orbit owns storage: the designer hands it the schema.
      onSave={(schema) => db.forms.update(form.id, { schema })}
    />
  );
}`;

/**
 * The home page's playground: the real designer embedded in Orbit CRM, a
 * pretend customer app that owns the header, the Save button and the
 * database. The other tabs show the same schema rendered, as JSON, and as
 * the code that ships it.
 */
export function Playground() {
  const [view, setView] = useState<View>('builder');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [accent, setAccent] = useState<string | null>(null);
  const [schema, setSchema] = useState<FormSchema>(RECIPES.wizard.schema);
  const [status, setStatus] = useState({ text: 'No changes yet', dirty: false });
  const [submitted, setSubmitted] = useState<Record<string, unknown> | null>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const save = () => setStatus({ text: `Saved · ${countFields(schema.fields)} fields`, dirty: false });
  const select = (i: number, focus?: boolean) => {
    const next = VIEWS[(i + VIEWS.length) % VIEWS.length];
    setView(next.id);
    setSubmitted(null);
    if (focus) tabs.current[(i + VIEWS.length) % VIEWS.length]?.focus();
  };

  return (
    <div className="site-pg site-reveal">
      <div className="site-pg-bar">
        <div className="site-pg-group">
          <div
            className="kw-seg"
            role="tablist"
            aria-label="Playground output"
            onKeyDown={(e) => {
              if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
              e.preventDefault();
              select(VIEWS.findIndex((v) => v.id === view) + (e.key === 'ArrowRight' ? 1 : -1), true);
            }}
          >
            {VIEWS.map((v, i) => (
              <button
                key={v.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`pg-tab-${v.id}`}
                aria-selected={view === v.id}
                aria-controls={`view-${v.id}`}
                tabIndex={view === v.id ? 0 : -1}
                onClick={() => select(i)}
              >
                <Icon name={v.icon} className="kw-i-sm" />
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <span className="site-pg-spacer" />
        <div className="site-pg-group">
          <span className="site-pg-label" id="accentLabel">
            Match host brand
          </span>
          <div className="site-swatches" role="group" aria-labelledby="accentLabel">
            {SWATCHES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`site-swatch${s.value ? '' : ' is-default'}`}
                style={s.value ? { background: s.value } : undefined}
                aria-pressed={accent === s.value}
                aria-label={s.label}
                title={s.label}
                onClick={() => setAccent(s.value)}
              />
            ))}
          </div>
        </div>
        <div className="site-pg-group">
          <Link className="kw-btn kw-btn-sm" href="/builder" onClick={() => openInBuilder(schema)}>
            <Icon name="maximize" className="kw-i-sm" />
            Open the full builder
          </Link>
        </div>
        <div className="site-pg-group">
          <div className="kw-seg" role="group" aria-label="Builder theme">
            <button type="button" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>
              <Icon name="sun" className="kw-i-sm" />
              Light
            </button>
            <button type="button" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>
              <Icon name="moon" className="kw-i-sm" />
              Dark
            </button>
          </div>
        </div>
      </div>

      <div className="site-browser">
        <div className="site-browser-bar" aria-hidden="true">
          <span className="site-dots">
            <i />
            <i />
            <i />
          </span>
          <div className="site-url">
            <Icon name="lock" className="kw-i-xs" />
            <span>
              app.orbit-crm.example/<b>settings/forms/new</b>
            </span>
          </div>
          <span className="site-bar-end" />
        </div>
        <div
          className="site-host"
          data-kw-theme={theme}
          style={accent ? ({ '--host-accent': accent } as React.CSSProperties) : undefined}
        >
          <div className="site-host-head">
            <span className="site-host-logo">
              <i aria-hidden="true">O</i>Orbit CRM
            </span>
            <nav className="site-host-nav" aria-label="Orbit CRM navigation (demo)">
              <span>Contacts</span>
              <span>Deals</span>
              <span className="is-on">Forms</span>
              <span>Reports</span>
            </nav>
            <div className="site-host-actions">
              <span className={`site-host-status${status.dirty ? ' is-dirty' : ''}`} role="status">
                <i aria-hidden="true" />
                <span>{status.text}</span>
              </span>
              <button type="button" className="site-host-save" onClick={save}>
                <Icon name="check" className="kw-i-sm" />
                Save form
              </button>
            </div>
          </div>
          <div className="site-host-body">
            <div className={`site-view${view === 'builder' ? ' is-on' : ''}`} id="view-builder" role="tabpanel" aria-labelledby="pg-tab-builder">
              <div className="site-builder-slot">
                <FormBuilder
                  initialSchema={RECIPES.wizard.schema}
                  // Its own draft, so the playground never overwrites the full builder's.
                  storageKey="kraftwizard.forms.playground.draft"
                  sanitize={sanitize}
                  theme={theme}
                  onChange={(next) => {
                    setSchema(next);
                    setStatus({ text: 'Unsaved changes', dirty: true });
                  }}
                  onSave={(next) => {
                    setSchema(next);
                    setStatus({ text: `Saved · ${countFields(next.fields)} fields`, dirty: false });
                  }}
                />
              </div>
            </div>
            {view === 'render' ? (
              <div className="site-view is-on" id="view-render" role="tabpanel" aria-labelledby="pg-tab-render">
                <div className="site-view-pad">
                  <p className="fs-out-note">
                    The same schema, rendered by the free MIT renderer exactly as your customers will see it. Submit it to see what your{' '}
                    <span className="site-code-inline">onSubmit</span> handler receives.
                  </p>
                  <div className="fs-paper">
                    <KraftForm schema={schema} sanitize={sanitize} colorScheme={theme} onSubmit={(values) => setSubmitted(values)} />
                  </div>
                  {submitted ? (
                    <div className="fs-values" aria-live="polite">
                      <CodeBlock lang="json" label="Your onSubmit handler received" code={JSON.stringify(submitted, null, 2)} />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
            {view === 'json' ? (
              <div className="site-view is-on" id="view-json" role="tabpanel" aria-labelledby="pg-tab-json">
                <div className="site-view-pad">
                  <p className="fs-out-note">What Orbit stores when you press Save — plain, versionable JSON.</p>
                  <CodeBlock lang="json" label={`${schema.id || 'form'}.form.json`} code={JSON.stringify(schema, null, 2)} />
                </div>
              </div>
            ) : null}
            {view === 'react' ? (
              <div className="site-view is-on" id="view-react" role="tabpanel" aria-labelledby="pg-tab-react">
                <div className="site-view-pad">
                  <p className="fs-out-note">Render the saved schema with the free renderer, and embed the designer where your users build forms.</p>
                  <CodeBlock lang="tsx" label="Render it — MIT" code={RENDER_CODE(schema.id || 'customer-onboarding')} />
                  <div style={{ height: 14 }} />
                  <CodeBlock lang="tsx" label="Embed the designer — licensed" code={EMBED_CODE} />
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <div className="site-pg-foot">
        <span>
          <Icon name="shield" className="kw-i-sm" />
          Unlicensed, it’s fully functional. Away from local addresses it shows an evaluation watermark until you add a key.
        </span>
        <span>
          <Icon name="palette" className="kw-i-sm" />
          “Match host brand” re-tints Orbit’s own buttons; the builder’s Theme panel styles the form.
        </span>
        <span>
          <Icon name="database" className="kw-i-sm" />
          “Save form” is Orbit’s button: Orbit takes the schema from the designer and stores the JSON.
        </span>
      </div>
    </div>
  );
}
