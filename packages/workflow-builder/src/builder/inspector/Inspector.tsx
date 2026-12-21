/**
 * The right-hand inspector: the workflow's overview when nothing is
 * selected, a summary when several steps are, and the step's settings and
 * test data when one is.
 */
import { portsOf } from '@kraftwizard/workflow-core';
import { issueText } from '../../i18n';
import { Icon } from '../../ui/Icon';
import { useBuilder, useEditor, useUi } from '../context';
import { Guard } from '../Guard';
import { SharedContext, useSharedValue } from './state';
import { StepInspector } from './StepInspector';

const fmtMs = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 10_000 ? 1 : 0)} s`);

export function Inspector() {
  const shared = useSharedValue();
  const count = useEditor((s) => s.selection.length);
  const node = useEditor((s) => (s.selection.length === 1 ? s.definition.nodes.find((n) => n.id === s.selection[0]) : undefined));
  return (
    <SharedContext.Provider value={shared}>
      {/* Selecting another step tries again (G-07). */}
      <Guard area="inspector" id={node?.id} key={node?.id}>
        {count > 1 ? <Multi /> : node ? <StepInspector node={node} /> : <Overview />}
      </Guard>
    </SharedContext.Provider>
  );
}

/** Nothing selected: the workflow, its health and its numbers. */
function Overview() {
  const { t, ui, actions, manifestOf } = useBuilder();
  const def = useEditor((s) => s.definition);
  const issues = useEditor((s) => s.issues);
  const record = useUi((s) => s.run.record);
  const running = useUi((s) => s.run.running);
  const name = (id: string) => def.nodes.find((n) => n.id === id)?.name ?? id;
  const branches = def.nodes.filter((n) => {
    const m = manifestOf(n.type);
    return m ? portsOf(m, n.settings).length > 1 : false;
  }).length;
  const ms = record?.startedAt && record.endedAt ? Date.parse(record.endedAt) - Date.parse(record.startedAt) : null;
  const last = record && !running ? `${record.status === 'failed' ? t('stats.failed') : t('stats.passed')}${ms != null ? ` · ${fmtMs(ms)}` : ''}` : '—';

  return (
    <>
      <div className="kwwb-insp-head">
        <div className="kwwb-insp-id">
          <span className="kwwb-insp-tile" style={{ ['--c' as string]: 'var(--kw-flow)' }} aria-hidden="true">
            <Icon name="workflow" />
          </span>
          <div className="kwwb-insp-title">
            <b>{def.name}</b>
            <span className="kwwb-insp-type">
              <code>{def.id}</code>
              {def.version != null ? ` · v${def.version}` : ''}
            </span>
          </div>
          <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-only-narrow" onClick={() => ui.set({ inspectorOpen: false })} aria-label={t('insp.close')}>
            <Icon name="x" className="kw-i-sm" />
          </button>
        </div>
      </div>
      <div className="kwwb-insp-body">
        <div className="kwwb-insp-empty">
          <div className="kwwb-empty-ico">
            <Icon name="workflow" className="kw-i-lg" />
          </div>
          <b>{t('insp.select')}</b>
          <p>{t('insp.selectText')}</p>
        </div>
        <section className="kwwb-sec" aria-label={t('set.health')}>
          <div className="kwwb-sec-title">{t('set.health')}</div>
          {!def.nodes.length ? (
            <div className="kwwb-issue is-warning">
              <Icon name="info" className="kw-i-sm" />
              <span>{t('health.add')}</span>
            </div>
          ) : !issues.length ? (
            <div className="kwwb-ready">
              <Icon name="check-circle" className="kw-i-sm" />
              {t('health.ok')}
            </div>
          ) : (
            <div className="kwwb-issues">
              {issues.map((i, k) => (
                <div key={k} className={`kwwb-issue${i.level === 'warning' ? ' is-warning' : ''}`}>
                  <Icon name={i.level === 'warning' ? 'info' : 'alert'} className="kw-i-sm" />
                  <span>
                    {i.nodeId ? <b>{name(i.nodeId)} — </b> : null}
                    {issueText(t, i)}
                  </span>
                  {i.nodeId ? (
                    <button type="button" onClick={() => actions.showField(i.nodeId!, i.field)}>
                      {t('health.show')}
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="kwwb-sec" aria-label={t('set.glance')}>
          <div className="kwwb-sec-title">{t('set.glance')}</div>
          <div className="kwwb-stats">
            <div className="kwwb-stat">
              <b>{def.nodes.length}</b>
              <span>{t('stats.steps')}</span>
            </div>
            <div className="kwwb-stat">
              <b>{branches}</b>
              <span>{t(`stats.branches.${branches === 1 ? 'one' : 'other'}`)}</span>
            </div>
            <div className="kwwb-stat">
              <b style={{ fontSize: 13, lineHeight: 1.6 }}>{last}</b>
              <span>{t('stats.last')}</span>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}

/** Several steps selected: how many, and what can be done to all of them. */
function Multi() {
  const { t, ui, actions, readOnly, features, manifestOf, props } = useBuilder();
  const ids = useEditor((s) => s.selection);
  const nodes = useEditor((s) => s.definition.nodes);
  const running = useUi((s) => s.run.running);
  const locked = readOnly || running;
  const picked = ids.map((id) => nodes.find((n) => n.id === id)).filter((n): n is NonNullable<typeof n> => !!n);
  const n = picked.length;
  const duplicable = picked.filter((x) => !manifestOf(x.type)?.trigger);
  return (
    <>
      <div className="kwwb-insp-head">
        <div className="kwwb-insp-id">
          <span className="kwwb-insp-tile" aria-hidden="true">
            <Icon name="layers" />
          </span>
          <div className="kwwb-insp-title">
            <b>{t(`insp.multi.${n === 1 ? 'one' : 'other'}`, { n }, n === 1 ? '{n} step selected' : '{n} steps selected')}</b>
            <span className="kwwb-insp-type">{picked.map((x) => x.name ?? x.id).join(', ')}</span>
          </div>
          <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm kwwb-only-narrow" onClick={() => ui.set({ inspectorOpen: false })} aria-label={t('insp.close')}>
            <Icon name="x" className="kw-i-sm" />
          </button>
        </div>
      </div>
      <div className="kwwb-insp-body">
        <p className="kwwb-desc">{t('insp.multiText')}</p>
        {locked ? null : (
          <div className="kwwb-io-acts" style={{ justifyContent: 'flex-start', gap: 6 }}>
            {features.duplicate && duplicable.length ? (
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => duplicable.forEach((x) => actions.duplicate(x.id))}>
                <Icon name="copy" className="kw-i-sm" />
                {t('insp.dupAll')}
              </button>
            ) : null}
            {features.notes ? (
              <button type="button" className="kw-btn kw-btn-sm" onClick={() => actions.groupSteps(picked.map((x) => x.id))}>
                <Icon name="layers" className="kw-i-sm" />
                {t('insp.group')}
              </button>
            ) : null}
            {props.onSaveSnippet && features.copyPaste ? (
              <button type="button" className="kw-btn kw-btn-sm" aria-haspopup="dialog" onClick={() => ui.set({ overlay: { kind: 'snippet' } })}>
                <Icon name="layers" className="kw-i-sm" />
                {t('snip.save')}
              </button>
            ) : null}
            {features.delete ? (
              <button type="button" className="kw-btn kw-btn-sm kw-btn-danger" onClick={() => actions.deleteSteps(ids)}>
                <Icon name="trash" className="kw-i-sm" />
                {t('insp.delAll')}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
