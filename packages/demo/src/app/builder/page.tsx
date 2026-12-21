'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { FieldDefinition, FormSchema } from '@kraftwizard/forms-core';
import { Icon, SiteNav, useTheme } from '@kraftwizard/site-kit';
import { sanitize } from '../../components/site/forms';
import { useBuilderHandoff } from '../../components/site/handoff';
// Builder chrome, loaded only on this route. Published as
// `@kraftwizard/forms-builder/styles.css`.
import '../../../../builder/src/styles/builder.css';

// Loaded on this route only, so the other pages don't carry the designer.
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

const countFields = (fields: FieldDefinition[] = []): number =>
  fields.reduce((n, f) => n + (f.type === 'wizard' || f.type === 'wizardStep' ? 0 : 1) + countFields(f.children), 0);

/**
 * The real designer, full screen, as the design prototype draws it
 * (internal/prototypes/kraftwizard/forms-builder.html), running without a
 * licence key. "Show host app" puts it inside Orbit CRM, a pretend customer
 * app whose own Save button receives the schema, as `onSave` would.
 */
export default function BuilderPage() {
  // The designer follows the site's theme through its own prop.
  const { resolvedTheme } = useTheme();
  const handoff = useBuilderHandoff();
  // The handed-over form until "Start over" drops it.
  const [dropped, setDropped] = useState(false);
  const initial = dropped ? undefined : handoff.schema;
  const ready = handoff.ready;
  const [generation, setGeneration] = useState(0);
  const [frame, setFrame] = useState(false);
  const [status, setStatus] = useState<{ text: string; dirty: boolean }>({ text: 'No changes yet', dirty: false });
  const latest = useRef<FormSchema | null>(null);

  useEffect(() => {
    setFrame(new URLSearchParams(location.search).get('frame') === 'orbit');
  }, []);

  const toggleFrame = () => {
    const on = !frame;
    setFrame(on);
    const url = new URL(location.href);
    if (on) url.searchParams.set('frame', 'orbit');
    else url.searchParams.delete('frame');
    history.replaceState(null, '', url);
  };

  const save = (schema: FormSchema | null) => {
    if (!schema) return;
    setStatus({ text: `Saved · ${countFields(schema.fields)} fields`, dirty: false });
  };

  const startOver = async () => {
    const { clearBuilderDraft } = await import('@kraftwizard/forms-builder');
    clearBuilderDraft();
    latest.current = null;
    setDropped(true);
    setGeneration((g) => g + 1);
    setStatus({ text: 'No changes yet', dirty: false });
  };

  return (
    <div className="fs-app">
      <a className="site-skip" href="#content">
        Skip to the builder
      </a>
      <SiteNav announce={false} wide />
      <main id="content" tabIndex={-1} className="fs-bld" style={{ outline: 'none' }}>
        <div className="fs-bld-bar">
          <div className="fs-bld-title">
            <h1>Form builder</h1>
            <p>
              The designer as <span className="site-code-inline">@kraftwizard/forms-builder</span> ships it, running unlicensed.
            </p>
          </div>
          <div className="fs-bld-tools">
            <label className="fs-bld-switch">
              <span id="frameLabel">Show host app</span>
              <button
                type="button"
                className="kw-switch"
                role="switch"
                aria-checked={frame}
                aria-labelledby="frameLabel"
                onClick={toggleFrame}
              />
            </label>
            <span className="fs-bld-draft">
              <Icon name="history" className="kw-i-sm" />
              <span>Drafts save in this browser</span>
            </span>
            <button type="button" className="kw-btn kw-btn-sm kw-btn-ghost" onClick={startOver}>
              <Icon name="undo" className="kw-i-sm" />
              Start over
            </button>
            <Link className="kw-btn kw-btn-sm" href="/docs#embed">
              Embed it in your app <Icon name="arrow-right" className="kw-i-sm" />
            </Link>
          </div>
        </div>

        <div className="fs-bld-stage" data-frame={frame ? 'on' : 'off'}>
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
                  app.orbit-crm.example/<b>settings/forms/edit</b>
                </span>
              </div>
              <span className="site-bar-end" />
            </div>
            <div className="site-host">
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
                  <button type="button" className="site-host-save" onClick={() => save(latest.current)}>
                    <Icon name="check" className="kw-i-sm" />
                    Save form
                  </button>
                </div>
              </div>
              <div className="site-host-body">
                <div className="fs-bld-slot">
                  {ready ? (
                    // A sanitizer lets HTML fields render as HTML on the canvas
                    // and in the preview; without one they show plain text.
                    <FormBuilder
                      key={generation}
                      initialSchema={initial}
                      sanitize={sanitize}
                      theme={resolvedTheme}
                      onChange={(schema) => {
                        latest.current = schema;
                        setStatus({ text: 'Unsaved changes', dirty: true });
                      }}
                      onSave={(schema) => save(schema)}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
