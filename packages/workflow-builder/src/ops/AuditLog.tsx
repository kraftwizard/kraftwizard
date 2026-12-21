/**
 * The audit log: every run action, activation and data export or
 * deletion, filtered by tenant, actor, action, target and time, and exported
 * as CSV or JSON. The host loads the events from wherever it keeps them.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { AuditAction, AuditEvent } from '@kraftwizard/workflow-core';
import { auditToCsv, type AuditFilter } from '@kraftwizard/workflow-core/ops';
import { OpsIcon as Icon } from './icons';
import { Time } from '../runs/parts';
import { download, OpsShell, useT, type OpsProps } from './shell';

/** The props of {@link AuditLog}. */
export interface AuditLogProps extends OpsProps {
  /** One page of events, newest first, for a filter; `cursor` for the next page. */
  load: (filter: AuditFilter, cursor: string | null) => Promise<{ items: AuditEvent[]; cursor?: string | null }>;
  /** Tenants to filter by, for a host that runs several. */
  tenants?: Array<{ id: string; name: string }>;
}

const ACTIONS: AuditAction[] = ['run.cancelled', 'run.paused', 'run.resumed', 'run.retried', 'run.replayed', 'run.rerun', 'run.step_skipped', 'run.migrated', 'approval.decided', 'workflow.activated', 'workflow.deactivated', 'runs.deleted', 'tenant.exported', 'tenant.deleted'];

/** Lists, filters and exports audit events. */
export function AuditLog(p: AuditLogProps) {
  const t = useT(p);
  const id = useId();
  const [filter, setFilter] = useState<AuditFilter>({});
  const [items, setItems] = useState<AuditEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const loadRef = useRef(p.load);
  loadRef.current = p.load;
  const fetchPage = useCallback(async (f: AuditFilter, cursor: string | null) => {
    setState('loading');
    try {
      const page = await loadRef.current(f, cursor);
      setItems((cur) => (cursor ? [...cur, ...page.items] : page.items));
      setNext(page.cursor ?? null);
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);
  useEffect(() => void fetchPage(filter, null), [filter, fetchPage]);
  const patch = (x: Partial<AuditFilter>) => setFilter((f) => Object.fromEntries(Object.entries({ ...f, ...x }).filter(([, v]) => v !== '' && v !== undefined)) as AuditFilter);
  const day = (v: string, end: boolean) => (v ? `${v}T${end ? '23:59:59.999' : '00:00:00.000'}Z` : undefined);
  return (
    <OpsShell p={p} t={t} label={t('au.title', null, 'Audit log')}>
      <div className="kwops-head">
        <b>{t('au.title', null, 'Audit log')}</b>
        <span className="kwops-space" />
        <button type="button" className="kw-btn kw-btn-sm" disabled={!items.length} onClick={() => download('audit-log.csv', 'text/csv', auditToCsv(items))}>
          <Icon name="download" className="kw-i-sm" />
          {t('au.csv', null, 'Export CSV')}
        </button>
        <button type="button" className="kw-btn kw-btn-sm" disabled={!items.length} onClick={() => download('audit-log.json', 'application/json', JSON.stringify(items, null, 2))}>
          <Icon name="download" className="kw-i-sm" />
          {t('au.json', null, 'Export JSON')}
        </button>
      </div>
      <div className="kwops-filters" role="search" aria-label={t('au.filters', null, 'Filters')}>
        {p.tenants?.length ? (
          <select className="kw-input kw-select" aria-label={t('au.tenant', null, 'Tenant')} value={filter.tenantId ?? ''} onChange={(e) => patch({ tenantId: e.target.value })}>
            <option value="">{t('au.allTenants', null, 'All tenants')}</option>
            {p.tenants.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        ) : null}
        <input className="kw-input" aria-label={t('au.actor', null, 'Actor')} placeholder={t('au.actor', null, 'Actor')} value={filter.actor ?? ''} onChange={(e) => patch({ actor: e.target.value })} />
        <select className="kw-input kw-select" aria-label={t('au.action', null, 'Action')} value={typeof filter.action === 'string' ? filter.action : ''} onChange={(e) => patch({ action: e.target.value })}>
          <option value="">{t('au.allActions', null, 'All actions')}</option>
          {ACTIONS.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <input className="kw-input" aria-label={t('au.target', null, 'Run or workflow ID')} placeholder={t('au.target', null, 'Run or workflow ID')} value={filter.targetId ?? ''} onChange={(e) => patch({ targetId: e.target.value })} />
        <label htmlFor={`${id}-from`}>{t('au.from', null, 'From')}</label>
        <input id={`${id}-from`} className="kw-input" type="date" onChange={(e) => patch({ from: day(e.target.value, false) })} />
        <label htmlFor={`${id}-to`}>{t('au.to', null, 'To')}</label>
        <input id={`${id}-to`} className="kw-input" type="date" onChange={(e) => patch({ to: day(e.target.value, true) })} />
      </div>
      {state === 'error' ? (
        <p role="alert" className="kwwb-lib-empty">
          {t('au.error', null, 'Couldn’t load the audit log.')}{' '}
          <button type="button" className="kwwb-linkbtn" onClick={() => void fetchPage(filter, null)}>
            {t('au.retry', null, 'Try again')}
          </button>
        </p>
      ) : null}
      {state === 'ready' && !items.length ? <p className="kwwb-lib-empty">{t('au.none', null, 'No audit events match.')}</p> : null}
      <table className="kwops-table" aria-busy={state === 'loading'}>
        <thead>
          <tr>
            <th scope="col">{t('au.when', null, 'When')}</th>
            <th scope="col">{t('au.actor', null, 'Actor')}</th>
            <th scope="col">{t('au.action', null, 'Action')}</th>
            <th scope="col">{t('au.targetCol', null, 'Target')}</th>
            {p.tenants?.length ? <th scope="col">{t('au.tenant', null, 'Tenant')}</th> : null}
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id}>
              <td>
                <Time iso={e.at} t={t} />
              </td>
              <td>{e.actor.name ?? e.actor.id}</td>
              <td>
                <code>{e.action}</code>
              </td>
              <td>
                {e.target.type} <code>{e.target.id}</code>
              </td>
              {p.tenants?.length ? <td>{p.tenants.find((x) => x.id === e.tenantId)?.name ?? e.tenantId}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      {next ? (
        <button type="button" className="kw-btn kw-btn-sm" disabled={state === 'loading'} onClick={() => void fetchPage(filter, next)}>
          {t('au.more', null, 'Load more')}
        </button>
      ) : null}
    </OpsShell>
  );
}
