import { describe, it, expect } from 'vitest';
import { compilePattern, describePatternProblem, patternProblem, setPatternEngine, testPattern, MAX_PATTERN_INPUT } from './safePattern';
import { createFormStore } from '../store/formStore';
import { FieldTypeRegistry } from '../registry/descriptor';
import { isFieldVisible } from '../engine/conditionalEngine';
import { validateSchema } from './validateSchema';
import type { FormSchema } from '../types/schema';

/**
 * Patterns from a schema are tested on the main thread, on every keystroke
 * (SEC-05). `^(a+)+$` against 30 characters took about five seconds: an
 * innocent pasted pattern, or a hostile schema, froze the tab.
 */

const FREEZER = '^(a+)+$';
const ATTACK = `${'a'.repeat(30)}!`;

const elapsed = (run: () => unknown) => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe('patternProblem', () => {
  it.each([
    [FREEZER, 'nested-quantifier'],
    ['(a*)*', 'nested-quantifier'],
    ['(.*a){12}', 'nested-quantifier'],
    ['^(https?:\\/\\/)?([\\da-z.-]+)\\.([a-z.]{2,6})([\\/\\w .-]*)*\\/?$', 'nested-quantifier'],
    ['(\\d{1,3})+', 'nested-quantifier'],
    ['(a|aa)+', 'nested-quantifier'],
    // Bounded, and still exponential: alternatives under any repeat (F-03).
    ['^(a|aa){1,500}$', 'nested-quantifier'],
    ['(?:ab|a){2,9}', 'nested-quantifier'],
    // Side by side over the same characters: polynomial (F-03).
    ['\\d*\\d*\\d*x', 'overlapping-repeats'],
    ['\\s*\\s*x', 'overlapping-repeats'],
    ['(\\d*)\\d*', 'overlapping-repeats'],
    ['^\\w+\\s*\\w*$', 'overlapping-repeats'],
    ['.*.*=', 'overlapping-repeats'],
    ['[a-z]+[a-c]+', 'overlapping-repeats'],
    ['((a+)b)+', 'nested-quantifier'],
    ['a{1,100000}', 'large-repeat'],
    ['(a{1,40}){1,40}', 'large-repeat'],
    ['([a-z', 'invalid'],
    ['a'.repeat(1001), 'too-long'],
  ])('rejects %s (%s)', (source, problem) => {
    expect(patternProblem(source)).toBe(problem);
  });

  it.each([
    '^\\d{5}$',
    '^[A-Z]{2}\\d{6}$',
    '^(\\d{1,3}\\.){3}\\d{1,3}$',
    '^\\+?[0-9 ()-]{7,20}$',
    '^[^<>]*$',
    '^(?=.*\\d)(?=.*[a-z]).{8,}$',
    '^[\\w.+-]+@[\\w-]+\\.[\\w.-]+$',
    '(\\d{2})+',
    '^(?:\\d{3}|\\d{4})$',
    '^(?<area>\\d{3})-\\d{4}$',
    '[(+*]',
    'a\\(b+\\)+',
    '^[A-Za-z ]+$',
    '^\\d+(\\.\\d{1,2})?$',
    '^\\d{3}-\\d{4}$',
    '^[^@\\s]+@[^@\\s]+$',
    '^(?:\\+?1[-. ]?)?\\(?\\d{3}\\)?[-. ]?\\d{3}[-. ]?\\d{4}$',
    '^[A-Z]+\\d+$',
    '^\\d+\\s+[a-z]+$',
    '^[\\d\\s-]{7,15}$',
    '^INV-\\d{4}-\\d{4}$',
  ])('accepts %s', (source) => {
    expect(patternProblem(source)).toBeNull();
  });
});

describe('compiling and testing', () => {
  it('compiles each pattern once', () => {
    expect(compilePattern('^\\d+$')).toBe(compilePattern('^\\d+$'));
    expect(compilePattern(FREEZER)).toBeNull();
  });

  it('does not test input past the cap', () => {
    expect(testPattern('^a*$', 'a'.repeat(MAX_PATTERN_INPUT))).toBe(true);
    expect(testPattern('^a*$', 'a'.repeat(MAX_PATTERN_INPUT + 1))).toBe(false);
    expect(testPattern(FREEZER, 'aaa')).toBeUndefined();
  });
});

describe('a pattern that would freeze the page', () => {
  const registry = new FieldTypeRegistry();
  registry.register({ type: 'text', component: (() => null) as never, label: 'Text', category: 'field', defaultValue: '' });

  it('is not run by a pattern rule', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1',
      fields: [{ id: 'code', name: 'code', type: 'text', validation: [{ type: 'pattern', value: FREEZER }] }],
    };
    const store = createFormStore(schema, { registry });
    store.getState().setValue('code', ATTACK);
    const start = performance.now();
    await store.getState().validateField('code');
    expect(performance.now() - start).toBeLessThan(200);
    expect(store.getState().errors.code).toBeUndefined();
  });

  it('never matches in a condition', () => {
    const conditions = [
      { when: { field: 'code', operator: 'matches' as const, value: FREEZER }, then: { action: 'hide' as const } },
    ];
    let visible = false;
    expect(elapsed(() => (visible = isFieldVisible(conditions, { code: ATTACK })))).toBeLessThan(200);
    expect(visible).toBe(true);
  });

  it('is reported by validateSchema, without failing the schema', () => {
    const { valid, issues } = validateSchema({
      id: 'f',
      version: '1',
      fields: [
        { id: 'a', name: 'a', type: 'text', validation: [{ type: 'pattern', value: FREEZER }] },
        {
          id: 'b',
          name: 'b',
          type: 'text',
          conditions: [{ when: { field: 'a', operator: 'matches', value: '(x*)*' }, then: { action: 'hide' } }],
        },
      ],
    }, { registry });
    expect(valid).toBe(true);
    expect(issues.filter((issue) => issue.code === 'unsafe-pattern').map((issue) => issue.path)).toEqual([
      'fields[0].validation[0].value',
      'fields[1].conditions[0].when.value',
    ]);
  });

  it('still lets a sound pattern validate', async () => {
    const schema: FormSchema = {
      id: 'f',
      version: '1',
      fields: [{ id: 'zip', name: 'zip', type: 'text', validation: [{ type: 'pattern', value: '^\\d{5}$', message: 'Five digits' }] }],
    };
    const store = createFormStore(schema, { registry });
    store.getState().setValue('zip', '12a45');
    await store.getState().validateField('zip');
    expect(store.getState().errors.zip).toBe('Five digits');
  });
});

describe('describing a pattern that is not used', () => {
  it.each(['invalid', 'too-long', 'nested-quantifier', 'large-repeat'] as const)('explains %s', (problem) => {
    expect(describePatternProblem(problem)).toMatch(/\w/);
  });

  it('reads lookbehinds, literal braces and lazy repeats as a pattern does', () => {
    expect(patternProblem('(?<=a)b+')).toBeNull();
    expect(patternProblem('(?<!a)b+')).toBeNull();
    expect(patternProblem('a{b')).toBeNull();
    expect(patternProblem('(ab){2}c+?')).toBeNull();
    expect(patternProblem('(?:a+)+?')).toBe('nested-quantifier');
  });
});

describe('the patterns the guard used to let through (F-03)', () => {
  // Each took seconds to minutes on input a submitter controls.
  it.each([
    ['^(a|aa){1,500}$', `${'a'.repeat(4_000)}b`],
    ['\\d*\\d*\\d*x', '1'.repeat(MAX_PATTERN_INPUT)],
    ['\\s*\\s*x', ' '.repeat(MAX_PATTERN_INPUT)],
  ])('%s is refused, and testing it costs nothing', (source, input) => {
    expect(patternProblem(source)).not.toBeNull();
    expect(elapsed(() => expect(testPattern(`^(?:${source})$`, input)).toBeUndefined())).toBeLessThan(500);
  });
});

describe('a linear-time engine installed with setPatternEngine', () => {
  it('runs the patterns the guard allows, and only those', () => {
    const compiled: string[] = [];
    try {
      setPatternEngine((source, flags) => {
        if (source.includes('(?=')) throw new Error('no lookarounds');
        compiled.push(source);
        const regex = new RegExp(source, flags);
        return { test: (value) => regex.test(value) };
      });
      expect(testPattern('^\\d{3}$', '123')).toBe(true);
      expect(testPattern('^\\d{3}$', '12a')).toBe(false);
      expect(compiled).toEqual(['^\\d{3}$']);
      // What the guard refuses still checks nothing, as in the browser.
      expect(testPattern(FREEZER, 'aaa')).toBeUndefined();
      // What the engine cannot compile runs on RegExp.
      expect(testPattern('^(?=.*\\d).{2,}$', 'a1')).toBe(true);
      expect(testPattern('^a*$', 'a'.repeat(MAX_PATTERN_INPUT + 1))).toBe(false);
    } finally {
      setPatternEngine(null);
    }
    expect(testPattern('^\\d{3}$', '123')).toBe(true);
  });
});
