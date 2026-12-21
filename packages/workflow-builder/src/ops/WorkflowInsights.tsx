/**
 * Insights: success rates, durations and volumes per workflow, from
 * what `insights()` in workflow-core returns — the host's own run data.
 */
import type { Insights } from '@kraftwizard/workflow-core/ops';
import { fmtMs } from '../runs/format';
import { OpsShell, useT, type OpsProps } from './shell';

/** The props of {@link WorkflowInsights}. */
export interface WorkflowInsightsProps extends OpsProps {
  data: Insights;
  /** Workflow names by ID; IDs show without them. */
  names?: Record<string, string>;
  onOpenWorkflow?: (workflowId: string) => void;
}

const pct = (r: number | null) => (r === null ? '—' : `${Math.round(r * 1000) / 10}%`);

function Bars({ series, label }: { series: Insights['workflows'][number]['series']; label: string }) {
  const max = Math.max(1, ...series.map((s) => s.runs));
  const w = 6;
  return (
    <svg className="kwops-bars" width={series.length * (w + 2)} height={28} role="img" aria-label={label}>
      {series.map((s, i) => {
        const h = Math.round((s.runs / max) * 26);
        const f = Math.round((s.failed / max) * 26);
        return (
          <g key={s.at}>
            <rect x={i * (w + 2)} y={28 - h} width={w} height={h} className="is-ok" />
            {f ? <rect x={i * (w + 2)} y={28 - f} width={w} height={f} className="is-failed" /> : null}
          </g>
        );
      })}
    </svg>
  );
}

/** Success rates, durations and volumes per workflow. */
export function WorkflowInsights(p: WorkflowInsightsProps) {
  const t = useT(p);
  const d = p.data;
  const tile = (label: string, value: string) => (
    <div className="kwops-tile">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
  return (
    <OpsShell p={p} t={t} label={t('ins2.title', null, 'Insights')}>
      <div className="kwops-tiles">
        {tile(t('ins2.runs', null, 'Runs'), String(d.totals.runs))}
        {tile(t('ins2.success', null, 'Success rate'), pct(d.totals.successRate))}
        {tile(t('ins2.p50', null, 'Median duration'), d.totals.durationMs ? fmtMs(d.totals.durationMs.p50) : '—')}
        {tile(t('ins2.p95', null, '95th percentile'), d.totals.durationMs ? fmtMs(d.totals.durationMs.p95) : '—')}
      </div>
      {!d.workflows.length ? <p className="kwwb-lib-empty">{t('ins2.none', null, 'No runs in this period.')}</p> : null}
      <table className="kwops-table">
        <thead>
          <tr>
            <th scope="col">{t('ins2.workflow', null, 'Workflow')}</th>
            <th scope="col">{t('ins2.runs', null, 'Runs')}</th>
            <th scope="col">{t('ins2.failed', null, 'Failed')}</th>
            <th scope="col">{t('ins2.success', null, 'Success rate')}</th>
            <th scope="col">{t('ins2.p95', null, '95th percentile')}</th>
            <th scope="col">{t('ins2.volume', null, 'Volume')}</th>
          </tr>
        </thead>
        <tbody>
          {d.workflows.map((w) => {
            const label = p.names?.[w.workflowId] ?? w.workflowId;
            return (
              <tr key={w.workflowId}>
                <th scope="row">{p.onOpenWorkflow ? <button type="button" className="kwwb-linkbtn" onClick={() => p.onOpenWorkflow!(w.workflowId)}>{label}</button> : label}</th>
                <td>{w.runs}</td>
                <td>{w.failed}</td>
                <td>{pct(w.successRate)}</td>
                <td>{w.durationMs ? fmtMs(w.durationMs.p95) : '—'}</td>
                <td>
                  <Bars series={w.series} label={t('ins2.bars', { name: label, n: w.runs }, '{name}: {n} runs, per day')} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </OpsShell>
  );
}
