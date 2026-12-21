/**
 * Real run records for the run components' tests, made by running the
 * lead-routing fixture through the workflow-core runtime on memory adapters:
 * a dry test run that succeeded, a production run waiting for an approval,
 * and a production run that failed (no handler for the email step).
 * Test-only; not exported from the package.
 */
import { MemoryQueue, MemoryStorage, createRuntime, type RunEvent, type RunRecord, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { leadRouting } from '../test/fixtures';

export const INPUT = { company: 'Acme', email: 'ada@acme.com', name: 'Ada', phone: '555-0100' };

export function approvalRouting(): WorkflowDefinition {
  const def = leadRouting();
  def.nodes[2] = {
    id: 'email',
    type: 'approval.request',
    name: 'Manager approval',
    settings: { approver: 'sam@acme.com', message: 'Route this lead?', timeout: 2, unit: 'days' },
    x: -150,
    y: 260,
  };
  return def;
}

export interface TestRuns {
  definition: WorkflowDefinition;
  succeeded: RunRecord;
  waiting: RunRecord;
  waitingDefinition: WorkflowDefinition;
  failed: RunRecord;
  failedEvents: RunEvent[];
}

export async function makeRuns(): Promise<TestRuns> {
  const rt = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue() });
  const definition = leadRouting();
  const succeeded = await rt.test(definition, INPUT, { tenantId: 't', testMode: 'dry' });

  const waitingDefinition = approvalRouting();
  const w = await rt.start(waitingDefinition, INPUT, { tenantId: 't' });
  await rt.drain();
  const waiting = (await rt.get('t', w.id))!;

  const f = await rt.start(definition, INPUT, { tenantId: 't' });
  await rt.drain();
  const failed = (await rt.get('t', f.id))!;
  const failedEvents = await rt.events('t', f.id);

  return { definition, succeeded: { ...succeeded, version: 3 }, waiting: { ...waiting, version: 4 }, waitingDefinition, failed: { ...failed, version: 3 }, failedEvents };
}
