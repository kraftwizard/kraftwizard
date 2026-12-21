'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { WorkflowBuilderHandle } from '@kraftwizard/workflow-builder';
import { useTheme, CodeBlock, Icon } from '@kraftwizard/site-kit';
import { FILTERS, type Recipe } from '../../data/recipes';
import { orbitRegistry, TEMPLATES } from '../../data/workflows';
import { Editor } from './lazy';
import { ENV, SECRETS } from './orbit';

type Tab = 'flow' | 'def' | 'code';
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'flow', label: 'Workflow' },
  { id: 'def', label: 'Definition' },
  { id: 'code', label: 'Code' },
];

/**
 * One recipe: its workflow on a read-only editor — mounted when the card
 * comes near the screen — its definition, and the code a backend needs.
 * "Run a test" is the editor's own dry run, in this browser.
 */
export function RecipeCard({ recipe, hidden }: { recipe: Recipe; hidden: boolean }) {
  const { resolvedTheme } = useTheme();
  const registry = useMemo(() => orbitRegistry(), []);
  const definition = useMemo(() => recipe.definition(), [recipe]);
  const [tab, setTab] = useState<Tab>('flow');
  const [mounted, setMounted] = useState(false);
  const editor = useRef<WorkflowBuilderHandle | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const el = canvas.current;
    if (!el || mounted) return;
    if (!('IntersectionObserver' in window)) return setMounted(true);
    const seen = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setMounted(true), { rootMargin: '200px 0px' });
    seen.observe(el);
    return () => seen.disconnect();
  }, [mounted]);

  const runTest = () => {
    setTab('flow');
    setMounted(true);
    // The editor loads on demand: wait for its handle, then run.
    const started = Date.now();
    const go = () => {
      if (editor.current) {
        requestAnimationFrame(() => {
          editor.current?.fit();
          void editor.current?.testRun('dry');
        });
      } else if (Date.now() - started < 8000) requestAnimationFrame(go);
    };
    go();
  };

  const select = (i: number, focus: boolean) => {
    const next = TABS[(i + TABS.length) % TABS.length];
    setTab(next.id);
    if (focus) tabs.current[(i + TABS.length) % TABS.length]?.focus();
    if (next.id === 'flow') requestAnimationFrame(() => editor.current?.fit());
  };

  const job = FILTERS.find((f) => f.id === recipe.filters[0])?.label;
  const also = recipe.filters.slice(1).map((id) => FILTERS.find((f) => f.id === id)?.label);
  const id = recipe.id;

  return (
    <article className="kws-example" id={id} hidden={hidden}>
      <div className="kws-example-head">
        <div>
          <h2>{recipe.title}</h2>
          <p>{recipe.summary}</p>
          <div className="kws-example-tags">
            {[job, ...also].map((label) => (
              <span key={label} className="kw-badge">
                {label}
              </span>
            ))}
            {recipe.shows.map((label) => (
              <span key={label} className="kw-badge kw-flow">
                {label}
              </span>
            ))}
          </div>
        </div>
        <div className="kws-example-acts">
          <button type="button" className="kw-btn kw-btn-sm" onClick={runTest}>
            <Icon name="play" className="kw-i-sm" />
            Run a test
          </button>
        </div>
      </div>
      <div className="kws-example-bar">
        <div
          className="kw-tabs"
          role="tablist"
          aria-label={recipe.title}
          onKeyDown={(e) => {
            const i = TABS.findIndex((t) => t.id === tab);
            const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
            if (next === undefined) return;
            e.preventDefault();
            select(next, true);
          }}
        >
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              className="kw-tab"
              role="tab"
              id={`${id}-${t.id}-tab`}
              aria-selected={tab === t.id}
              aria-controls={`${id}-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => select(i, false)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="kws-example-panel" id={`${id}-flow`} role="tabpanel" aria-labelledby={`${id}-flow-tab`} hidden={tab !== 'flow'}>
        <div className="kws-example-canvas" ref={canvas}>
          {mounted ? (
            <Editor
              handle={editor}
              definition={definition}
              readOnly
              chrome="embedded"
              height="100%"
              theme={resolvedTheme}
              sampleInput={recipe.input}
              registry={registry}
              templates={TEMPLATES}
              env={ENV}
              secrets={SECRETS}
              toolbar={{ hide: ['more'] }}
              features={{ versions: false, templates: false }}
              messages={{ 'ro.banner': 'Read-only here — open it in the builder to change it.' }}
              onError={({ area, error }) => console.warn(`[examples] the editor reported a problem in ${area}:`, error)}
            />
          ) : null}
        </div>
      </div>
      <div className="kws-example-panel" id={`${id}-def`} role="tabpanel" aria-labelledby={`${id}-def-tab`} hidden={tab !== 'def'}>
        <div className="kws-example-code">
          <CodeBlock code={JSON.stringify(definition, null, 2)} lang="json" label={`${definition.id}.json`} />
        </div>
      </div>
      <div className="kws-example-panel" id={`${id}-code`} role="tabpanel" aria-labelledby={`${id}-code-tab`} hidden={tab !== 'code'}>
        <div className="kws-example-code">
          {recipe.code.map((c) => (
            <CodeBlock key={c.label} code={c.code} lang={c.lang} label={c.label} />
          ))}
        </div>
      </div>
      <div className="kws-example-foot">
        <span>
          <Icon name="cpu" className="kw-i-sm" />
          Test runs here are dry runs in your browser — nothing is sent.
        </span>
        <span style={{ marginLeft: 'auto' }}>
          {recipe.sample ? (
            <Link className="kw-btn kw-btn-sm" href={`/builder?sample=${recipe.sample}`}>
              <Icon name="maximize" className="kw-i-sm" />
              Open in the builder
            </Link>
          ) : null}
        </span>
      </div>
    </article>
  );
}
