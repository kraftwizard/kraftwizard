/**
 * Expressions' functions added since the first release (MAP-03, MAP-04) in the
 * editor: suggested in templates and as pipes, avoided by new step IDs, and
 * hidden where a step is named after one.
 */
import { describe, expect, it } from 'vitest';
import { createStepRegistry } from '@kraftwizard/workflow-core';
import { leadRouting } from '../../test/fixtures';
import { uniqueId } from '../../editor/operations';
import { completions, previewData, type CompletionContext } from './data';

const registry = createStepRegistry();
const t: CompletionContext['t'] = (key, _v, fallback) => fallback ?? key;
const context = (rename?: string): CompletionContext => {
  const definition = leadRouting();
  if (rename) {
    definition.nodes.find((n) => n.id === 'check')!.id = rename;
    for (const e of definition.edges) for (const end of ['from', 'to'] as const) if (e[end] === 'check') e[end] = rename;
  }
  const data = previewData({ definition, registry, record: null, pins: {}, testInput: null });
  return { definition, registry, nodeId: 'email', data, secrets: [], t };
};
const fns = (c: CompletionContext, token: string) => completions(c, token, 'var').filter((x) => x.kind === 'fn').map((x) => x.insert);

describe('functions added since the first release (MAP-03, MAP-04)', () => {
  it('suggests them with their signatures, and any function as a pipe', () => {
    // Regression: the suggestions listed the first release's functions only.
    expect(fns(context(), 'add')).toEqual(['addDays(', 'addHours(']);
    expect(completions(context(), 'get', 'var').find((x) => x.insert === 'get(')?.label).toBe('get(value, path, fallback)');
    expect(completions(context(), 'substr', 'pipe').map((x) => x.insert)).toEqual(['substring']);
  });

  it('doesn’t suggest a function a step’s ID hides in that workflow', () => {
    const c = context('get');
    expect(fns(c, 'get')).toEqual([]);
    expect(completions(c, 'get', 'pipe')).toEqual([]);
    expect(completions(c, 'get', 'var').some((x) => x.insert.startsWith('get.'))).toBe(true);
  });

  it('gives a new step an ID no function has', () => {
    const d = leadRouting();
    // Regression: a step type named like a new function took its name, and hid the function.
    expect(uniqueId(d, 'records.get')).toBe('records');
    expect(uniqueId(d, 'util.get')).toBe('get2');
    expect(uniqueId(d, 'logic.weekday')).toBe('weekday2');
  });
});
