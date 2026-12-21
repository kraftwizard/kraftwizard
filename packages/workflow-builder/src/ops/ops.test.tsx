import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createTestRuntime } from '../../../workflow-core/src/testing';
import type { AuditEvent, WorkflowDefinition } from '@kraftwizard/workflow-core';
import { insights, memoryAuditLog, type AlertRule } from '@kraftwizard/workflow-core/ops';
import { AlertRules, AuditLog, DEFAULT_ROLES, permissionsFor, RoleManager, RunCompare, WorkflowInsights, type Member, type Role } from '.';

afterEach(cleanup);
const T = 't';
const routing = (): WorkflowDefinition => ({
  id: 'wf_r',
  schemaVersion: 1,
  name: 'Route',
  nodes: [
    { id: 'start', type: 'trigger.manual', name: 'Start', settings: { inputs: 'score' } },
    { id: 'route', type: 'logic.if', name: 'Hot lead?', settings: { logic: 'all', conditions: [{ left: '{{start.score}}', op: 'gte', right: '70' }] } },
    { id: 'hot', type: 'util.set', name: 'Mark hot', settings: { name: 't', value: 'hot' } },
    { id: 'cold', type: 'util.set', name: 'Mark cold', settings: { name: 't', value: 'cold' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'route' },
    { id: 'e2', from: 'route', to: 'hot', port: 'true' },
    { id: 'e3', from: 'route', to: 'cold', port: 'false' },
  ],
});

describe('ops screens', () => {
  it('compares two runs side by side, marking where the paths split (INS-11)', async () => {
    const h = createTestRuntime();
    const a = await h.runtime.test(routing(), { score: 90 }, { tenantId: T });
    const b = await h.runtime.test(routing(), { score: 10 }, { tenantId: T });
    const { container } = render(<RunCompare a={a} b={b} definition={routing()} />);
    expect(screen.getByRole('region', { name: 'Compare runs' })).toBeTruthy();
    expect(container.querySelector('tr[data-step="route"]')!.className).toBe('is-split');
    expect(within(container.querySelector('tr[data-step="route"]') as HTMLElement).getByText('Paths split here')).toBeTruthy();
    expect(container.querySelector('tr[data-step="hot"]')!.className).toBe('is-only');
    expect(within(container.querySelector('tr[data-step="hot"]') as HTMLElement).getByText('Skipped')).toBeTruthy();
    expect(screen.getByText('The inputs differ')).toBeTruthy();
  });

  it('draws insights per workflow from the host’s run data (OBS-09)', async () => {
    const h = createTestRuntime();
    for (const score of [90, 10]) await h.runtime.start(routing(), { score }, { tenantId: T });
    await h.settle();
    const data = await insights(h.runtime, T, { from: '2026-01-04T00:00:00Z', to: '2026-01-06T00:00:00Z' });
    const onOpenWorkflow = vi.fn();
    render(<WorkflowInsights data={data} names={{ wf_r: 'Lead routing' }} onOpenWorkflow={onOpenWorkflow} />);
    expect(screen.getAllByText('100%')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Lead routing' }));
    expect(onOpenWorkflow).toHaveBeenCalledWith('wf_r');
    expect(screen.getByRole('img', { name: 'Lead routing: 2 runs, per day' })).toBeTruthy();
  });

  it('edits alert rules as data for watchAlerts (OBS-08)', () => {
    const seen: AlertRule[][] = [];
    function Host() {
      const [rules, setRules] = useState<AlertRule[]>([]);
      return <AlertRules value={rules} workflows={[{ id: 'wf_r', name: 'Lead routing' }]} onChange={(r) => (seen.push(r), setRules(r))} />;
    }
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'Add a rule' }));
    fireEvent.change(screen.getByLabelText('Failures'), { target: { value: '3' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Workflow' }), { target: { value: 'wf_r' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add a rule' }));
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Alert on' })[1], { target: { value: 'slowRuns' } });
    expect(seen.at(-1)).toEqual([{ kind: 'failedRuns', threshold: 3, windowMinutes: 60, workflowId: 'wf_r' }, { kind: 'slowRuns', seconds: 600 }]);
  });

  it('lists audit events with filters and exports them (TEN-15)', async () => {
    const log = memoryAuditLog();
    const h = createTestRuntime({ audit: log.sink });
    await h.runtime.activate(routing(), { tenantId: T, by: 'ada' });
    await h.runtime.activate({ ...routing(), id: 'wf_b' }, { tenantId: 'u', by: 'bo' });
    const load = vi.fn(async (f: object, cursor: string | null) => log.query(f, { cursor: cursor ?? undefined, limit: 50 }));
    const url = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: url, revokeObjectURL: vi.fn() });
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const { container } = render(<AuditLog load={load} tenants={[{ id: T, name: 'Acme' }, { id: 'u', name: 'Umbrella' }]} />);
    const rows = () => container.querySelectorAll('tbody tr');
    await waitFor(() => expect(rows()).toHaveLength(2));
    fireEvent.change(screen.getByRole('combobox', { name: 'Tenant' }), { target: { value: T } });
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(load).toHaveBeenLastCalledWith({ tenantId: T }, null);
    fireEvent.change(screen.getByRole('textbox', { name: 'Actor' }), { target: { value: 'nobody' } });
    expect(await screen.findByText('No audit events match.')).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Actor' }), { target: { value: '' } });
    await waitFor(() => expect(rows()).toHaveLength(1));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
    });
    const blob = (url.mock.calls[0] as unknown as [Blob])[0];
    const text = await new Promise<string>((r) => {
      const fr = new FileReader();
      fr.onload = () => r(String(fr.result));
      fr.readAsText(blob);
    });
    expect(text).toContain('workflow.activated');
    expect(clicked).toHaveBeenCalled();
    clicked.mockRestore();
  });

  it('edits roles and members on the editor’s permission model, keeping someone able to publish (GOV-10)', () => {
    let state: { roles: Role[]; members: Member[] } = { roles: DEFAULT_ROLES, members: [{ id: 'u1', name: 'Ada', roleId: 'owner' }, { id: 'u2', name: 'Bo', roleId: 'viewer' }] };
    function Host() {
      const [s, set] = useState(state);
      return <RoleManager roles={s.roles} members={s.members} onChange={(n) => ((state = n), set(n))} />;
    }
    render(<Host />);
    expect((screen.getByRole('checkbox', { name: 'Owner: Publish' }) as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Editor: Publish' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Role of Bo' }), { target: { value: 'editor' } });
    expect(permissionsFor('u2', state.roles, state.members)).toEqual({ edit: true, test: true, publish: true, actOnRuns: false, viewRuns: true });
    // The last person who can publish can't lose it.
    fireEvent.click(screen.getByRole('checkbox', { name: 'Editor: Publish' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Role of Ada' }), { target: { value: 'viewer' } });
    expect(state.members.find((m) => m.id === 'u1')!.roleId).toBe('owner');
    fireEvent.click(screen.getByRole('button', { name: 'Add a role' }));
    expect(state.roles).toHaveLength(5);
    expect(permissionsFor('ghost', state.roles, state.members)).toEqual({ edit: false, test: false, publish: false, actOnRuns: false, viewRuns: false });
    // Viewers see runs (EMB-07); the new role starts with nothing.
    expect(screen.getByRole('checkbox', { name: 'Viewer: View runs' })).toHaveProperty('checked', true);
    expect((screen.getByRole('button', { name: 'Delete Editor' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

void ({} as AuditEvent);

describe('ops icons', () => {
  it('are the editor’s own, so the two sets never drift apart', async () => {
    const { OPS_ICONS } = await import('./icons');
    const { ICONS } = await import('../ui/iconData');
    for (const [name, body] of Object.entries(OPS_ICONS)) expect(body, name).toBe(ICONS[name]);
  });
});
