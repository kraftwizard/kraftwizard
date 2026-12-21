/**
 * Compare versions: every change between two versions, or a
 * version and the draft — steps added, removed, changed down to each
 * setting, moved, connections, and the workflow's own fields — and, against
 * the draft, the changed steps marked on the canvas. Loaded when first opened.
 */
import { useId, useMemo, useState } from 'react';
import { diffDefinitions, type ValueChange, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { useBuilder, useEditor } from '../context';
import type { VersionInfo } from '../types';
import { versionDefinition } from '../useShown';
import { Pop } from './Pop';

const show = (v: unknown) => {
  if (v === undefined) return '—';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 120 ? `${s.slice(0, 117)}…` : s;
};

export function Diff({ from, versions }: { from: VersionInfo; versions: VersionInfo[] }) {
  const { t, ui, registry } = useBuilder();
  const id = useId();
  const draft = useEditor((s) => s.definition);
  const [a, setA] = useState(String(from.version));
  const [b, setB] = useState('draft');
  const defOf = (key: string): WorkflowDefinition => {
    const v = versions.find((x) => String(x.version) === key);
    return v ? versionDefinition(v, registry) : draft;
  };
  const before = defOf(a);
  const after = defOf(b);
  const d = useMemo(() => diffDefinitions(before, after), [before, after]);
  const nameIn = (def: WorkflowDefinition, nid: string) => def.nodes.find((n) => n.id === nid)?.name ?? nid;
  const label = (key: string) => (key === 'draft' ? t('ver.draft') : `v${key}`);
  const changes = (list: ValueChange[]) => (
    <ul className="kwwb-diff-vals">
      {list.map((c) => (
        <li key={c.path}>
          <code>{c.path}</code> <del>{show(c.before)}</del> <span className="kw-to">→</span> <ins>{show(c.after)}</ins>
        </li>
      ))}
    </ul>
  );
  const pick = (value: string, set: (v: string) => void, labelText: string, withDraft: boolean) => (
    <select className="kw-input kw-select" aria-label={labelText} value={value} onChange={(e) => set(e.target.value)}>
      {withDraft ? <option value="draft">{t('ver.draft')}</option> : null}
      {versions.map((v) => (
        <option key={v.version} value={String(v.version)}>
          v{v.version}
        </option>
      ))}
    </select>
  );
  const edgeName = (def: WorkflowDefinition, e: { from: string; to: string; port?: string }) => `${nameIn(def, e.from)}${e.port ? ` (${e.port})` : ''} → ${nameIn(def, e.to)}`;
  return (
    <Pop title={t('diff.title', null, 'Compare versions')} icon="history" width={460} place="center">
      <div className="kwwb-pop-body kwwb-diff" id={id}>
        <div className="kwwb-row">
          {pick(a, setA, t('diff.from', null, 'From'), false)}
          {pick(b, setB, t('diff.to', null, 'To'), true)}
        </div>
        {d.same ? <p>{t('diff.same', null, 'No differences.')}</p> : null}
        {d.workflow.length ? (
          <section aria-label={t('diff.workflow', null, 'Workflow')}>
            <h4>{t('diff.workflow', null, 'Workflow')}</h4>
            {changes(d.workflow)}
          </section>
        ) : null}
        {d.added.length ? (
          <section aria-label={t('diff.added', null, 'Added')}>
            <h4 className="is-added">{t('diff.added', null, 'Added')}</h4>
            <ul>{d.added.map((x) => <li key={x}>{nameIn(after, x)}</li>)}</ul>
          </section>
        ) : null}
        {d.removed.length ? (
          <section aria-label={t('diff.removed', null, 'Removed')}>
            <h4 className="is-removed">{t('diff.removed', null, 'Removed')}</h4>
            <ul>{d.removed.map((x) => <li key={x}>{nameIn(before, x)}</li>)}</ul>
          </section>
        ) : null}
        {d.changed.length ? (
          <section aria-label={t('diff.changed', null, 'Changed')}>
            <h4 className="is-changed">{t('diff.changed', null, 'Changed')}</h4>
            {d.changed.map((c) => (
              <div key={c.id}>
                <b>{nameIn(after, c.id)}</b>
                {changes(c.changes)}
              </div>
            ))}
          </section>
        ) : null}
        {d.moved.length ? <p className="kwwb-panel-sub">{t.n('diff.moved', d.moved.length)}</p> : null}
        {d.edges.added.length || d.edges.removed.length ? (
          <section aria-label={t('diff.edges', null, 'Connections')}>
            <h4>{t('diff.edges', null, 'Connections')}</h4>
            <ul>
              {d.edges.added.map((e) => <li key={`+${e.id}`} className="is-added">+ {edgeName(after, e)}</li>)}
              {d.edges.removed.map((e) => <li key={`-${e.id}`} className="is-removed">− {edgeName(before, e)}</li>)}
            </ul>
          </section>
        ) : null}
        <div className="kwwb-pop-actions" style={{ marginTop: 12 }}>
          {b === 'draft' && !d.same ? (
            <button
              type="button"
              className="kw-btn kw-btn-primary kw-btn-sm"
              onClick={() => ui.set({ overlay: null, diff: { label: label(a), added: d.added, changed: d.changed.map((c) => c.id), removed: d.removed.map((x) => nameIn(before, x)) } })}
            >
              {t('diff.onCanvas', null, 'Show on the canvas')}
            </button>
          ) : null}
        </div>
      </div>
    </Pop>
  );
}
