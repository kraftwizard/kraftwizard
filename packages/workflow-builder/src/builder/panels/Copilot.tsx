/**
 * The copilot: describe a workflow or a change, and the host's model
 * drafts it. The draft is a proposal: the panel shows what it adds, changes
 * and removes and the problems it has, and only Apply changes the workflow —
 * as one step Undo takes back. Loaded when first opened.
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { WorkflowDefinition } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor } from '../context';
import { PanelHead } from './PanelHead';
import { addMessages } from '../../i18n';
import { copilotMessages } from './Copilot.messages';
import { copilotRequest, readCopilotAnswer, type CopilotProposal } from '../../ai/copilot';

addMessages(copilotMessages);

export function Copilot() {
  const { t, props, store, ui, registry, allowed, actions, readOnly } = useBuilder();
  const current = useEditor((s) => s.definition);
  const id = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{ p: CopilotProposal; base: WorkflowDefinition } | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);
  const editing = current.nodes.length > 0;

  const draft = async () => {
    if (!props.model || !text.trim()) return;
    abort.current?.abort();
    const ctl = (abort.current = new AbortController());
    setBusy(true);
    setError(null);
    setProposal(null);
    const base = store.getState().definition;
    try {
      const res = await props.model(copilotRequest({ description: text.trim(), current: base, registry, allowed, signal: ctl.signal }));
      if (ctl.signal.aborted) return;
      setProposal({ p: readCopilotAnswer(res.text, { current: base, registry, allowed, check: (d) => store.check(d) }), base });
    } catch (e) {
      if (ctl.signal.aborted) return;
      setError(t('cp.failed', { msg: e instanceof Error ? e.message : String(e) }));
      actions.report('copilot', e);
    } finally {
      if (abort.current === ctl) setBusy(false);
    }
  };

  const apply = () => {
    if (!proposal || proposal.p.blocked) return;
    if (readOnly || ui.get().run.running) return actions.toast(t('ro.blocked'));
    // Someone (or a co-editor) changed the workflow since the draft: applying it would undo their work.
    if (store.getState().definition !== proposal.base) {
      setError(t('cp.stale'));
      setProposal(null);
      return;
    }
    store.apply(proposal.p.definition, { select: [] });
    setProposal(null);
    setText('');
    requestAnimationFrame(() => actions.fit());
    actions.toast(t('cp.applied'), { tone: 'success', action: { label: t('tb.undo'), run: () => store.undo() } });
    actions.announce(t('cp.applied'));
  };

  const p = proposal?.p;
  const nameIn = (def: WorkflowDefinition, nodeId: string) => def.nodes.find((n) => n.id === nodeId)?.name ?? nodeId;
  const errors = p ? p.issues.filter((i) => i.level === 'error') : [];

  return (
    <div className="kwwb-copilot">
      <PanelHead title={t('cp.title')} />
      <div className="kwwb-panel-body">
        <p className="kwwb-copilot-muted">{editing ? t('cp.introEdit') : t('cp.introNew')}</p>
        <label className="kw-label" htmlFor={id}>
          {t('cp.label')}
        </label>
        <textarea id={id} className="kw-input kw-textarea" rows={4} placeholder={t('cp.ph')} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
        <div className="kwwb-copilot-acts">
          <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" disabled={busy || !text.trim()} onClick={() => void draft()}>
            <Icon name={busy ? 'loader' : 'wand'} className="kw-i-sm" />
            {busy ? t('cp.working') : editing ? t('cp.goEdit') : t('cp.go')}
          </button>
          {busy ? (
            <button type="button" className="kw-btn kw-btn-sm" onClick={() => abort.current?.abort()}>
              {t('cp.cancel')}
            </button>
          ) : null}
        </div>
        <div role="status" aria-live="polite" className="kw-sr-only">
          {busy ? t('cp.working') : p ? t('cp.proposal') : ''}
        </div>
        {error ? (
          <p className="kwwb-issue" role="alert">
            {error}
          </p>
        ) : null}
        {p && proposal ? (
          <section className="kwwb-copilot-proposal" aria-label={t('cp.proposal')}>
            <h4>{t('cp.proposal')}</h4>
            {/* The model's words are plain text, never markup. */}
            {p.summary ? <p>{p.summary}</p> : null}
            {p.diff.same ? <p className="kwwb-copilot-muted">{t('cp.same')}</p> : null}
            <ul className="kwwb-copilot-diff">
              {p.diff.added.length ? (
                <li>
                  <b>{t.n('cp.added', p.diff.added.length)}</b>: {p.diff.added.map((x) => nameIn(p.definition, x)).join(', ')}
                </li>
              ) : null}
              {p.diff.changed.length ? (
                <li>
                  <b>{t.n('cp.changed', p.diff.changed.length)}</b>: {p.diff.changed.map((c) => nameIn(p.definition, c.id)).join(', ')}
                </li>
              ) : null}
              {p.diff.removed.length ? (
                <li>
                  <b>{t.n('cp.removed', p.diff.removed.length)}</b>: {p.diff.removed.map((x) => nameIn(proposal.base, x)).join(', ')}
                </li>
              ) : null}
              {p.diff.edges.added.length || p.diff.edges.removed.length ? <li>{t('cp.edges')}</li> : null}
            </ul>
            {p.refused.length ? <p className="kwwb-issue">{t('cp.refused', { types: p.refused.join(', ') })}</p> : null}
            {errors.length ? (
              <details className="kwwb-copilot-issues">
                <summary>{t.n('cp.issues', errors.length)}</summary>
                <ul>
                  {errors.slice(0, 8).map((i, k) => (
                    <li key={k}>{i.message}</li>
                  ))}
                </ul>
              </details>
            ) : null}
            {p.blocked ? (
              <p className="kwwb-issue" role="alert">
                {p.blocked.startsWith('unknown:') ? t('cp.blockedUnknown', { types: p.blocked.slice(8) }) : t('cp.blockedEmpty')}
              </p>
            ) : null}
            <p className="kwwb-copilot-muted">{t('cp.note')}</p>
            <div className="kwwb-copilot-acts">
              <button type="button" className="kw-btn kw-btn-primary kw-btn-sm" disabled={!!p.blocked || p.diff.same} onClick={apply}>
                {t('cp.apply')}
              </button>
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => setProposal(null)}>
                {t('cp.discard')}
              </button>
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
