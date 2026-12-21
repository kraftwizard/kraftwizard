'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { VersionInfo, WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon, SiteNav, useTheme } from '@kraftwizard/site-kit';
import { Editor } from '../../components/workflow/lazy';
import { DATA_SOURCES, ENV, formSchema, later, ORBIT_TERMS, orbitConnections, SECRETS, SENSITIVE, seedVersions } from '../../components/workflow/orbit';
import { blankWorkflow, orbitRegistry, SAMPLE_IDS, SAMPLES, TEMPLATES, type SampleId } from '../../data/workflows';

type Choice = SampleId | 'blank';
type Lang = 'en' | 'es';

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const isChoice = (value: string | null): value is Choice => value === 'blank' || SAMPLE_IDS.includes(value as SampleId);

/**
 * The real editor, full screen, as the design prototype draws it
 * (internal/prototypes/kraftwizard/workflow-builder.html), running without a
 * licence key. "Host app frame" puts it inside Orbit CRM, the pretend
 * customer, whose own Save button saves it; test runs are dry runs of the MIT
 * runtime in this browser. `?sample=goalTasks` opens a sample, `?frame=1`
 * the frame.
 */
export default function BuilderPage() {
  const { resolvedTheme } = useTheme();
  const registry = useMemo(() => orbitRegistry(), []);
  const connections = useMemo(() => orbitConnections(), []);
  const editor = useRef<WorkflowBuilderHandle | null>(null);
  const [ready, setReady] = useState(false);
  const [choice, setChoice] = useState<Choice>('leadRouting');
  const [framed, setFramed] = useState(false);
  const [lang, setLang] = useState<Lang>('en');
  const [status, setStatus] = useState<{ text: string; dirty: boolean }>({ text: 'No changes yet', dirty: false });
  const [revisions, setRevisions] = useState<Partial<Record<Choice, number>>>({});
  // Orbit's database, in this page.
  const saved = useRef<Partial<Record<Choice, WorkflowDefinition>>>({});
  const revs = useRef<Partial<Record<Choice, number>>>({});
  const versions = useRef<Partial<Record<SampleId, VersionInfo[]>>>({});
  const choiceRef = useRef(choice);
  choiceRef.current = choice;

  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const sample = q.get('sample');
    if (isChoice(sample)) setChoice(sample);
    setFramed(q.get('frame') === '1');
    setReady(true);
  }, []);

  const versionsOf = (s: SampleId) => (versions.current[s] ??= seedVersions(s));
  const definitionOf = (c: Choice) => clone(saved.current[c] ?? (c === 'blank' ? blankWorkflow() : SAMPLES[c].definition()));
  const revision = revisions[choice] ?? 1;

  const replaceQuery = (key: string, value: string | null) => {
    const url = new URL(location.href);
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    history.replaceState(null, '', url);
  };

  const pick = (next: Choice) => {
    if (editor.current?.isDirty()) saved.current[choice] = editor.current.getDefinition();
    setChoice(next);
    setStatus({ text: 'No changes yet', dirty: false });
    replaceQuery('sample', next === 'leadRouting' ? null : next);
  };

  const toggleFrame = () => {
    const on = !framed;
    setFramed(on);
    replaceQuery('frame', on ? '1' : null);
    requestAnimationFrame(() => editor.current?.fit());
  };

  const onSave = useCallback(async (definition: WorkflowDefinition) => {
    const c = choiceRef.current;
    saved.current[c] = clone(definition);
    const next = (revs.current[c] ?? 1) + 1;
    revs.current[c] = next;
    setRevisions({ ...revs.current });
    setStatus({ text: `Saved · revision ${next}`, dirty: false });
    return later({ revision: next }, 200);
  }, []);

  const onPublish = useCallback(async (definition: WorkflowDefinition, { note }: { note: string }) => {
    const c = choiceRef.current;
    const list = c === 'blank' ? [] : versionsOf(c);
    const version = Math.max(definition.version ?? 1, ...list.map((v) => v.version)) + 1;
    const published = { ...clone(definition), version };
    list.forEach((v) => (v.active = false));
    list.unshift({ version, by: 'You', at: new Date().toISOString(), note, active: true, definition: published });
    saved.current[c] = published;
    setStatus({ text: `Published · v${version}`, dirty: false });
    return later({ version }, 250);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sample = choice === 'blank' ? null : SAMPLES[choice];

  return (
    <div className="wbp-app">
      <a className="site-skip" href="#content">
        Skip to the builder
      </a>
      <SiteNav announce={false} wide />
      <main id="content" tabIndex={-1} className={`wbp${framed ? ' is-framed' : ''}`} style={{ outline: 'none' }}>
        <div className="wbp-bar">
          <h1>Workflow builder</h1>
          <div className="wbp-group">
            <label className="kw-sr-only" htmlFor="wbpSample">
              Start from
            </label>
            <select className="kw-select wbp-sel" id="wbpSample" value={choice} onChange={(e) => pick(e.target.value as Choice)}>
              {SAMPLE_IDS.map((id) => (
                <option key={id} value={id}>
                  {SAMPLES[id].label}
                </option>
              ))}
              <option value="blank">Blank workflow</option>
            </select>
          </div>
          <div className="wbp-group">
            <span className="site-pg-label" id="frameLabel">
              Host app frame
            </span>
            <button type="button" className="kw-switch" role="switch" aria-checked={framed} aria-labelledby="frameLabel" onClick={toggleFrame} />
          </div>
          <div className="wbp-group wbp-hide-md">
            <div className="kw-seg" role="group" aria-label="Language">
              {(['en', 'es'] as const).map((l) => (
                <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <span className="wbp-space" />
          <Link className="kw-btn kw-btn-sm wbp-hide-sm" href="/docs#embed">
            Embedding docs
          </Link>
          <Link className="kw-btn kw-btn-sm" href="/#playground">
            <Icon name="arrow-left" className="kw-i-sm" />
            <span className="wbp-hide-sm">Back to the tour</span>
            <span className="kw-sr-only">Back to the tour</span>
          </Link>
        </div>
        <div className="wbp-stage">
          <div className="wbp-frame">
            <div className="site-host">
              <div className="site-host-head">
                <span className="site-host-logo">
                  <i aria-hidden="true">O</i>Orbit CRM
                </span>
                <nav className="site-host-nav" aria-label="Orbit CRM navigation (demo)">
                  <span>Contacts</span>
                  <span>Deals</span>
                  <span>Forms</span>
                  <span className="is-on">Automations</span>
                </nav>
                <div className="site-host-actions">
                  <span className={`site-host-status${status.dirty ? ' is-dirty' : ''}`} role="status">
                    <i aria-hidden="true" />
                    <span>{status.text}</span>
                  </span>
                  <button type="button" className="site-host-save" onClick={() => void editor.current?.save()}>
                    <Icon name="check" className="kw-i-sm" />
                    Save automation
                  </button>
                </div>
              </div>
            </div>
            <div className="wbp-frame-body">
              <div className="wbp-slot">
                {ready ? (
                  <Editor
                    key={choice}
                    handle={editor}
                    definition={definitionOf(choice)}
                    revision={revision}
                    chrome="full"
                    height="100%"
                    wheel="pan"
                    theme={resolvedTheme}
                    sampleInput={sample?.input ?? {}}
                    sampleLabel={sample?.inputLabel}
                    locale={lang}
                    // In Orbit's frame the editor speaks Orbit's words, and Orbit's header has the Save button.
                    messages={framed ? ORBIT_TERMS[lang] : undefined}
                    toolbar={framed ? { hide: ['save'] } : undefined}
                    registry={registry}
                    templates={TEMPLATES}
                    dataSources={DATA_SOURCES}
                    formSchema={formSchema}
                    connections={connections}
                    env={ENV}
                    secrets={SECRETS}
                    sensitive={SENSITIVE}
                    versions={choice === 'blank' ? undefined : () => later(versionsOf(choice), 400)}
                    onSave={onSave}
                    onPublish={onPublish}
                    onActivateVersion={(v) => {
                      if (choiceRef.current !== 'blank') versionsOf(choiceRef.current).forEach((x) => (x.active = x.version === v.version));
                      return later(undefined, 200);
                    }}
                    onDeactivateVersion={() => {
                      if (choiceRef.current !== 'blank') versionsOf(choiceRef.current).forEach((x) => (x.active = false));
                      return later(undefined, 200);
                    }}
                    onRestoreVersion={(v) => editor.current?.setDefinition(clone(v.definition))}
                    onDirtyChange={(dirty) => {
                      if (dirty) setStatus({ text: 'Unsaved changes', dirty: true });
                    }}
                    onError={({ area, error }) => console.warn(`[host] the editor reported a problem in ${area}:`, error)}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
