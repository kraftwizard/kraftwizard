/**
 * Alert rules: which failures, slow runs, missed schedules and
 * connection problems alert, edited as data the host passes to
 * `watchAlerts()` in workflow-core.
 */
import { useId } from 'react';
import type { AlertRule } from '@kraftwizard/workflow-core/ops';
import { OpsIcon as Icon } from './icons';
import { OpsShell, useT, type OpsProps } from './shell';

/** The props of {@link AlertRules}. */
export interface AlertRulesProps extends OpsProps {
  value: AlertRule[];
  onChange: (rules: AlertRule[]) => void;
  /** Workflows a rule can be narrowed to. */
  workflows?: Array<{ id: string; name: string }>;
  readOnly?: boolean;
}

const KINDS: AlertRule['kind'][] = ['failedRuns', 'slowRuns', 'missedSchedules', 'connectionProblems'];
const fresh = (kind: AlertRule['kind']): AlertRule =>
  kind === 'failedRuns' ? { kind, threshold: 1, windowMinutes: 60 } : kind === 'slowRuns' ? { kind, seconds: 600 } : kind === 'missedSchedules' ? { kind } : { kind };

/** Edits alert rules. */
export function AlertRules(p: AlertRulesProps) {
  const t = useT(p);
  const id = useId();
  const set = (i: number, r: AlertRule) => p.onChange(p.value.map((x, j) => (j === i ? r : x)));
  const num = (v: string, min: number) => Math.max(min, Math.round(Number(v) || min));
  return (
    <OpsShell p={p} t={t} label={t('al.title', null, 'Alert rules')}>
      <div className="kwops-head">
        <b>{t('al.title', null, 'Alert rules')}</b>
      </div>
      {!p.value.length ? <p className="kwwb-lib-empty">{t('al.none', null, 'No alert rules yet.')}</p> : null}
      <ul className="kwops-rules">
        {p.value.map((r, i) => (
          <li key={i} className="kwops-rule" aria-label={t(`al.kind.${r.kind}`, null, r.kind)}>
            <select className="kw-input kw-select" aria-label={t('al.when', null, 'Alert on')} value={r.kind} disabled={p.readOnly} onChange={(e) => set(i, fresh(e.target.value as AlertRule['kind']))}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`al.kind.${k}`, null, k)}
                </option>
              ))}
            </select>
            {r.kind === 'failedRuns' ? (
              <>
                <label htmlFor={`${id}-${i}-n`}>{t('al.threshold', null, 'Failures')}</label>
                <input id={`${id}-${i}-n`} className="kw-input" type="number" min={1} value={r.threshold ?? 1} readOnly={p.readOnly} onChange={(e) => set(i, { ...r, threshold: num(e.target.value, 1) })} />
                <label htmlFor={`${id}-${i}-w`}>{t('al.window', null, 'within minutes')}</label>
                <input id={`${id}-${i}-w`} className="kw-input" type="number" min={1} value={r.windowMinutes ?? 60} readOnly={p.readOnly} onChange={(e) => set(i, { ...r, windowMinutes: num(e.target.value, 1) })} />
              </>
            ) : null}
            {r.kind === 'slowRuns' ? (
              <>
                <label htmlFor={`${id}-${i}-s`}>{t('al.seconds', null, 'Longer than seconds')}</label>
                <input id={`${id}-${i}-s`} className="kw-input" type="number" min={1} value={r.seconds} readOnly={p.readOnly} onChange={(e) => set(i, { ...r, seconds: num(e.target.value, 1) })} />
              </>
            ) : null}
            {r.kind !== 'connectionProblems' && p.workflows?.length ? (
              <select
                className="kw-input kw-select"
                aria-label={t('al.workflow', null, 'Workflow')}
                value={r.workflowId ?? ''}
                disabled={p.readOnly}
                onChange={(e) => {
                  const { workflowId: _w, ...rest } = r as AlertRule & { workflowId?: string };
                  void _w;
                  set(i, (e.target.value ? { ...rest, workflowId: e.target.value } : rest) as AlertRule);
                }}
              >
                <option value="">{t('al.any', null, 'Any workflow')}</option>
                {p.workflows.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            ) : null}
            {!p.readOnly ? (
              <button type="button" className="kw-btn kw-btn-ghost kw-btn-icon kw-btn-sm" aria-label={t('al.remove', null, 'Remove rule')} onClick={() => p.onChange(p.value.filter((_, j) => j !== i))}>
                <Icon name="trash" className="kw-i-sm" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {!p.readOnly ? (
        <button type="button" className="kw-btn kw-btn-sm" onClick={() => p.onChange([...p.value, fresh('failedRuns')])}>
          <Icon name="plus" className="kw-i-sm" />
          {t('al.add', null, 'Add a rule')}
        </button>
      ) : null}
    </OpsShell>
  );
}
