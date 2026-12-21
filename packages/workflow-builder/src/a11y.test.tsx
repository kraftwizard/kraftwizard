/**
 * Automated WCAG checks (axe-core) on every screen the package ships, for the
 * conformance statement (EMB-29, docs/accessibility.md). jsdom computes no
 * styles, so colour contrast isn't checked here; the statement gives the
 * measured ratios, and the smoke test checks focus rings in Chromium.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, createRef } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { createTestRuntime } from '../../workflow-core/src/testing';
import { insights, memoryAuditLog } from '@kraftwizard/workflow-core/ops';
import { WorkflowBuilder } from './builder/WorkflowBuilder';
import type { WorkflowBuilderHandle } from './builder/types';
import { RunInspector } from './runs/RunInspector';
import { RunList } from './runs/RunList';
import { makeRuns, type TestRuns } from './runs/test-records';
import { AlertRules, AuditLog, DEFAULT_ROLES, RoleManager, RunCompare, WorkflowInsights } from './ops';
import { leadRouting } from './test/fixtures';
import { loaded } from './test/lazy';
import ar from './locales/ar';

afterEach(cleanup);

/** WCAG 2.0–2.2 A and AA rules; colour contrast needs real layout. */
async function violations(el: Element): Promise<string[]> {
  const r = await axe.run(el, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }, rules: { 'color-contrast': { enabled: false } } });
  return r.violations.map((v) => `${v.id}: ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

let runs: TestRuns;
beforeAll(async () => {
  runs = await makeRuns();
});

describe('accessibility (EMB-29)', () => {
  it('the editor, with a step open in the inspector', async () => {
    const ref = createRef<WorkflowBuilderHandle>();
    const { container } = render(<WorkflowBuilder ref={ref} definition={leadRouting()} chrome="full" onSave={async () => undefined} onPublish={async () => undefined} />);
    expect(await violations(container)).toEqual([]);
    act(() => ref.current!.select('check'));
    await loaded();
    expect(await violations(container)).toEqual([]);
  });

  it('the editor right to left, in Arabic', async () => {
    const { container } = render(<WorkflowBuilder definition={leadRouting()} locale="ar" messages={ar} />);
    expect(await violations(container)).toEqual([]);
  });

  it('the run list and the run inspector', async () => {
    const list = render(<RunList load={async () => ({ runs: [runs.succeeded, runs.failed], next: null })} />);
    await waitFor(() => expect(list.container.querySelector('[role="option"]')).toBeTruthy());
    expect(await violations(list.container)).toEqual([]);
    list.unmount();
    const insp = render(<RunInspector run={runs.failed} definition={runs.definition} />);
    // With its side panel, which loads lazily.
    await loaded();
    expect(insp.container.querySelector('[role="tabpanel"]')).toBeTruthy();
    expect(await violations(insp.container)).toEqual([]);
  });

  it('the ops screens', async () => {
    const h = createTestRuntime();
    const a = await h.runtime.test(leadRouting(), { company: 'Acme', email: 'a@acme.com' }, { tenantId: 't' });
    const b = await h.runtime.test(leadRouting(), { email: 'b@b.com' }, { tenantId: 't' });
    const data = await insights(h.runtime, 't', { from: '2026-01-01T00:00:00Z', to: '2026-12-31T00:00:00Z' });
    const log = memoryAuditLog();
    const screens = [
      <RunCompare key="c" a={a} b={b} definition={leadRouting()} />,
      <WorkflowInsights key="i" data={data} names={{ wf_leads: 'Lead routing' }} />,
      <AlertRules key="a" value={[{ kind: 'failedRuns', threshold: 3, windowMinutes: 60 }, { kind: 'slowRuns', seconds: 600 }]} workflows={[{ id: 'wf_leads', name: 'Lead routing' }]} onChange={() => undefined} />,
      <AuditLog key="l" load={async (f, cursor) => log.query(f, { cursor: cursor ?? undefined, limit: 50 })} />,
      <RoleManager key="r" roles={DEFAULT_ROLES} members={[{ id: 'u1', name: 'Ada', roleId: 'owner' }]} onChange={() => undefined} />,
    ];
    for (const screen of screens) {
      const { container, unmount } = render(screen);
      await act(async () => new Promise((r) => setTimeout(r, 0)));
      expect(await violations(container)).toEqual([]);
      unmount();
    }
  });
});
