/**
 * Two runs side by side: each step's status and the output it left
 * by in both, with the step where the paths split, the steps only one ran and
 * the outputs that differ highlighted.
 */
import { useMemo } from 'react';
import { topoOrder, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { compareRuns } from '@kraftwizard/workflow-core/ops';
import { StatusBadge } from '../runs/parts';
import { OpsShell, useT, type OpsProps } from './shell';

/** The props of {@link RunCompare}. */
export interface RunCompareProps extends OpsProps {
  a: RunRecord;
  b: RunRecord;
  /** The definition, for step names and order. Without it, steps show by ID. */
  definition?: WorkflowDefinition | null;
}

const show = (v: unknown) => {
  const s = v === undefined ? '—' : typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 100 ? `${s.slice(0, 97)}…` : s;
};

/** Two runs side by side, their differences highlighted. */
export function RunCompare(p: RunCompareProps) {
  const t = useT(p);
  const order = useMemo(() => (p.definition ? topoOrder(p.definition) : undefined), [p.definition]);
  const c = useMemo(() => compareRuns(p.a, p.b, order), [p.a, p.b, order]);
  const name = (id: string) => p.definition?.nodes.find((n) => n.id === id)?.name ?? id;
  const ids = [...new Set([...(order ?? []), ...Object.keys(p.a.steps), ...Object.keys(p.b.steps)])].filter((id) => p.a.steps[id] || p.b.steps[id]);
  const kind = (id: string) =>
    c.splits.some((s) => s.nodeId === id) ? 'is-split' : c.onlyA.includes(id) || c.onlyB.includes(id) ? 'is-only' : c.outputs.some((o) => o.nodeId === id) || c.statuses.some((s) => s.nodeId === id) ? 'is-diff' : '';
  const cell = (r: RunRecord, id: string) => {
    const s = r.steps[id];
    if (!s) return <td className="is-none">{t('cmp.notRun', null, 'Didn’t run')}</td>;
    return (
      <td>
        <StatusBadge status={s.status} t={t} />
        {s.port && s.port !== 'out' ? <code className="kwops-port">{s.port}</code> : null}
      </td>
    );
  };
  return (
    <OpsShell p={p} t={t} label={t('cmp.title', null, 'Compare runs')}>
      <div className="kwops-head">
        <b>{t('cmp.title', null, 'Compare runs')}</b>
        <span>
          <code>{p.a.id}</code> · <code>{p.b.id}</code>
        </span>
        {c.same ? <span className="kw-badge kw-success">{t('cmp.same', null, 'No differences')}</span> : null}
      </div>
      {c.input.length ? (
        <div className="kwops-note" role="note">
          <b>{t('cmp.input', null, 'The inputs differ')}</b>
          <ul>
            {c.input.map((x) => (
              <li key={x.path}>
                <code>{x.path || '(input)'}</code> {show(x.before)} <span className="kw-to">→</span> {show(x.after)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <table className="kwops-table">
        <thead>
          <tr>
            <th scope="col">{t('cmp.step', null, 'Step')}</th>
            <th scope="col">{t('cmp.a', null, 'First run')}</th>
            <th scope="col">{t('cmp.b', null, 'Second run')}</th>
          </tr>
        </thead>
        <tbody>
          {ids.map((id) => {
            const diff = c.outputs.find((o) => o.nodeId === id);
            const k = kind(id);
            return (
              <tr key={id} className={k} data-step={id}>
                <th scope="row">
                  {name(id)}
                  {k === 'is-split' ? <span className="kw-badge kw-warning">{t('cmp.split', null, 'Paths split here')}</span> : null}
                  {diff ? (
                    <ul className="kwops-diff">
                      {diff.changes.map((x) => (
                        <li key={x.path}>
                          <code>{x.path || '(output)'}</code> <del>{show(x.before)}</del> <span className="kw-to">→</span> <ins>{show(x.after)}</ins>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </th>
                {cell(p.a, id)}
                {cell(p.b, id)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </OpsShell>
  );
}
