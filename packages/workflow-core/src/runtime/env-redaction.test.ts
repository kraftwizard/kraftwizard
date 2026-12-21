/** Secret `env` values (G-35): the names the host lists in `redactEnv` are redacted like secrets. */
import { describe, expect, it } from 'vitest';
import { createTestRuntime, type TestRuntimeOptions } from '../testing';
import { envSecrets, REDACTED } from './scope';
import type { RunEvent } from './types';
import type { WorkflowDefinition } from '../format/types';

const T = 'tenant_a';
const def: WorkflowDefinition = {
  id: 'wf_env',
  schemaVersion: 1,
  name: 'Env',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: {} },
    { id: 'key', type: 'util.set', settings: { name: 'k', value: 'key={{env.API_TOKEN}} region={{env.REGION}}' } },
    { id: 'nested', type: 'util.set', settings: { name: 'n', value: '{{env.DB.password}}' } },
  ],
  edges: [
    { id: 'e1', from: 'start', to: 'key' },
    { id: 'e2', from: 'key', to: 'nested' },
  ],
};
const env = { API_TOKEN: 'env-token-value-1234', REGION: 'eu-west-1', DB: { host: 'db.internal', password: 'db-password-5678' } };

describe('env values the host marks secret (G-35)', () => {
  it('lists the string values under each name, nested ones too', () => {
    expect(envSecrets(env, ['API_TOKEN', 'DB', 'MISSING']).sort()).toEqual(['db-password-5678', 'db.internal', 'env-token-value-1234']);
    expect(envSecrets(env, undefined)).toEqual([]);
    expect(envSecrets({ N: 123456 }, ['N'])).toEqual(['123456']);
  });

  it('redacts them in step outputs and events, and leaves the other env values alone', async () => {
    const options = { env, redactEnv: ['API_TOKEN', 'DB'] } as TestRuntimeOptions;
    const h = createTestRuntime(options);
    const events: RunEvent[] = [];
    h.runtime.on('*', (e) => void events.push(e));
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.status).toBe('succeeded');
    expect(run.steps.key.output).toEqual({ name: 'k', value: `key=${REDACTED} region=eu-west-1` });
    expect(run.steps.nested.output).toEqual({ name: 'n', value: REDACTED });
    expect(JSON.stringify([run, events])).not.toMatch(/env-token-value-1234|db-password-5678/);
  });

  it('keeps every env value as it is without redactEnv', async () => {
    const h = createTestRuntime({ env });
    const r = await h.runtime.start(def, {}, { tenantId: T });
    await h.settle();
    expect((await h.runtime.get(T, r.id))!.steps.key.output).toEqual({ name: 'k', value: 'key=env-token-value-1234 region=eu-west-1' });
  });
});
