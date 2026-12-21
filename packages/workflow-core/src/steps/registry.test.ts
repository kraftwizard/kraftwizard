import { describe, expect, it } from 'vitest';
import { createStepRegistry, StepRegistry } from './registry';
import { validate } from '../format/validate';
import type { StepManifest } from './types';

const custom = (patch: Record<string, unknown> = {}): StepManifest =>
  ({ type: 'acme.ping', version: 1, label: 'Ping', group: 'Actions', icon: 'zap', description: '', ports: [{ id: 'out', label: '' }], settings: [], output: {}, ...patch }) as StepManifest;

describe('the step registry (G-07)', () => {
  it('gives a setting without props empty ones, so the editor and the checks can read them', () => {
    const field = { id: 'to', name: 'to', type: 'text' };
    const registry = createStepRegistry([custom({ settings: [field] })]);
    expect(registry.get('acme.ping')!.settings).toEqual([{ ...field, props: {} }]);
    // The host's manifest is left as it was.
    expect(field).not.toHaveProperty('props');
    const definition = {
      id: 'wf',
      schemaVersion: 1,
      name: 'W',
      nodes: [
        { id: 'trigger', type: 'trigger.webhook', settings: {} },
        { id: 'p', type: 'acme.ping', settings: {} },
      ],
      edges: [{ id: 'e', from: 'trigger', to: 'p' }],
    };
    expect(() => validate(definition, { registry })).not.toThrow();
  });

  it('refuses a manifest without a type, or whose settings aren’t a list, saying which', () => {
    expect(() => createStepRegistry([custom({ type: undefined })])).toThrow(/needs a type/);
    expect(() => createStepRegistry([custom({ settings: { to: 'text' } })])).toThrow('acme.ping: settings must be a list of fields');
    expect(() => new StepRegistry([custom({ settings: undefined })])).toThrow('acme.ping: settings must be a list of fields');
    expect(() => createStepRegistry([null as unknown as StepManifest])).toThrow(/needs a type/);
  });
});
