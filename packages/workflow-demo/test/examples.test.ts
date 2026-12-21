import { describe, expect, it } from 'vitest';
import { createRuntime, MemoryQueue, MemoryStorage, migrate, validate, type WorkflowDefinition } from '@kraftwizard/workflow-core';
import { RECIPES } from '../src/data/recipes';
import { orbitRegistry, SAMPLES, TEMPLATES, templateInput } from '../src/data/workflows';

/**
 * Every workflow the site shows is a real definition: in the current format,
 * `validate()` finds no error and no warning, and a dry run — the runtime's
 * own, steps that call outside services returning sample output — succeeds.
 * The editor, the examples and the hero all show these, so a definition the
 * runtime would refuse can't reach the site.
 */

const registry = orbitRegistry();

const shown: Array<[string, WorkflowDefinition, unknown]> = [
  ...TEMPLATES.map((d) => [`template ${d.id}`, d, templateInput(d)] as [string, WorkflowDefinition, unknown]),
  ...Object.values(SAMPLES).map((s) => [`playground ${s.id}`, s.definition(), s.input] as [string, WorkflowDefinition, unknown]),
  ...RECIPES.map((r) => [`recipe ${r.id}`, r.definition(), r.input] as [string, WorkflowDefinition, unknown]),
];

describe('the workflows on the site', () => {
  it('include every template, sample and recipe', () => {
    expect(TEMPLATES).toHaveLength(8);
    expect(shown.length).toBeGreaterThanOrEqual(8 + 4 + 5);
  });

  it.each(shown)('%s is in the current format', (_, definition) => {
    expect(migrate(definition, registry).changes).toEqual([]);
  });

  it.each(shown)('%s validates with no issues', (_, definition) => {
    expect(validate(definition, { registry })).toEqual({ ok: true, issues: [] });
  });

  it.each(shown)('%s dry-runs to the end', async (_, definition, input) => {
    const runtime = createRuntime({ storage: new MemoryStorage(), queue: new MemoryQueue(), registry });
    const run = await runtime.test(definition, input, { tenantId: 'site', testMode: 'dry' });
    expect(run.error ?? null).toBeNull();
    expect(run.status).toBe('succeeded');
  });
});
