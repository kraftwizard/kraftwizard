import { describe, it, expect } from 'vitest';
import { evaluateFieldConditions } from './conditionalEngine';
import type { ConditionalRule, ConditionalOperator } from '../types/schema';

const show = (when: ConditionalRule['when']): ConditionalRule => ({
  when,
  then: { action: 'show' },
  else: { action: 'hide' },
});

/** Did the rule's `then` branch run? */
function fires(
  operator: ConditionalOperator,
  fieldValue: unknown,
  compareValue?: unknown
): boolean {
  const result = evaluateFieldConditions(
    [show({ field: 'a', operator, value: compareValue })],
    { a: fieldValue }
  );
  return result.visible;
}

describe('operators', () => {
  // One matching and one non-matching case per operator, so a regression in
  // any single branch of the switch is caught.
  const cases: Array<[ConditionalOperator, unknown, unknown, boolean]> = [
    ['equals', 'x', 'x', true],
    ['equals', 'x', 'y', false],
    ['notEquals', 'x', 'y', true],
    ['notEquals', 'x', 'x', false],
    ['contains', 'hello world', 'world', true],
    ['contains', 'hello', 'world', false],
    ['contains', ['a', 'b'], 'b', true],
    ['contains', ['a', 'b'], 'c', false],
    ['notContains', 'hello', 'world', true],
    ['notContains', 'hello world', 'world', false],
    ['startsWith', 'hello', 'hel', true],
    ['startsWith', 'hello', 'llo', false],
    ['endsWith', 'hello', 'llo', true],
    ['endsWith', 'hello', 'hel', false],
    ['gt', 5, 3, true],
    ['gt', 3, 5, false],
    ['gte', 5, 5, true],
    ['gte', 4, 5, false],
    ['lt', 3, 5, true],
    ['lt', 5, 3, false],
    ['lte', 5, 5, true],
    ['lte', 6, 5, false],
    ['isEmpty', '', undefined, true],
    ['isEmpty', 'x', undefined, false],
    ['isEmpty', [], undefined, true],
    ['isEmpty', null, undefined, true],
    ['isEmpty', '   ', undefined, true],
    ['isEmpty', '\t\n', undefined, true],
    ['isEmpty', [' '], undefined, true],
    ['isEmpty', ['', '  ', null], undefined, true],
    ['isEmpty', ['', 'x'], undefined, false],
    ['isEmpty', [false], undefined, false],
    ['isEmpty', [{ sku: '' }], undefined, false],
    ['isEmpty', [{}, ' '], undefined, false],
    ['isEmpty', [[]], undefined, false],
    ['isNotEmpty', ['  '], undefined, false],
    ['isEmpty', ' x ', undefined, false],
    ['isNotEmpty', 'x', undefined, true],
    ['isNotEmpty', '', undefined, false],
    ['isNotEmpty', '   ', undefined, false],
    ['lt', '  ', 5, false],
    ['matches', 'abc123', '^[a-z]+\\d+$', true],
    ['matches', 'ABC', '^[a-z]+$', false],
  ];

  for (const [operator, value, compare, expected] of cases) {
    it(`${operator}(${JSON.stringify(value)}, ${JSON.stringify(compare)}) → ${expected}`, () => {
      expect(fires(operator, value, compare)).toBe(expected);
    });
  }

  it('accepts the deprecated long-form aliases', () => {
    expect(fires('greaterThan' as ConditionalOperator, 5, 3)).toBe(true);
    expect(fires('lessThanOrEquals' as ConditionalOperator, 3, 5)).toBe(true);
  });

  it('does not throw on an invalid regex', () => {
    expect(fires('matches', 'abc', '([')).toBe(false);
  });

  it('treats an undefined field value as not matching, not as a crash', () => {
    const result = evaluateFieldConditions(
      [show({ field: 'missing', operator: 'equals', value: 'x' })],
      {}
    );
    expect(result.visible).toBe(false);
  });
});

describe('unfinished rules', () => {
  // The builder writes a condition row before the author picks a field. That
  // row must do nothing — not "hide", not "show".

  it('ignores a rule with no field, rather than firing its else branch', () => {
    const result = evaluateFieldConditions(
      [{ when: { field: '', operator: 'notEquals', value: 'x' }, then: { action: 'hide' } }],
      { a: 'anything' }
    );
    // `values[''] !== 'x'` is true, so this used to hide the field on creation.
    expect(result.visible).toBe(true);
  });

  it('ignores a whitespace-only field reference', () => {
    const result = evaluateFieldConditions(
      [{ when: { field: '   ', operator: 'isEmpty' }, then: { action: 'disable' } }],
      {}
    );
    expect(result.disabled).toBe(false);
  });

  it('does not let an unfinished row fail an AND group', () => {
    const result = evaluateFieldConditions(
      [
        show({
          field: 'a',
          operator: 'equals',
          value: 'x',
          and: [{ field: '', operator: 'equals', value: '' }],
        }),
      ],
      { a: 'x' }
    );
    expect(result.visible).toBe(true);
  });
});

describe('and / or groups', () => {
  // Precedence is `(base AND all(and)) OR any(or)`.

  it('requires every AND member', () => {
    const when = {
      field: 'a',
      operator: 'equals' as const,
      value: 'x',
      and: [{ field: 'b', operator: 'equals' as const, value: 'y' }],
    };
    expect(evaluateFieldConditions([show(when)], { a: 'x', b: 'y' }).visible).toBe(true);
    expect(evaluateFieldConditions([show(when)], { a: 'x', b: 'z' }).visible).toBe(false);
  });

  it('an OR member satisfies the expression even when the base fails', () => {
    const when = {
      field: 'a',
      operator: 'equals' as const,
      value: 'x',
      or: [{ field: 'b', operator: 'equals' as const, value: 'y' }],
    };
    expect(evaluateFieldConditions([show(when)], { a: 'no', b: 'y' }).visible).toBe(true);
    expect(evaluateFieldConditions([show(when)], { a: 'no', b: 'no' }).visible).toBe(false);
  });

  it('reads (base AND all of and) OR any of or, as documented (CORE-25)', () => {
    // A failing `and` used to end the evaluation before `or` was consulted.
    const when = {
      field: 'a',
      operator: 'equals' as const,
      value: 'x',
      and: [{ field: 'b', operator: 'equals' as const, value: 'y' }],
      or: [{ field: 'c', operator: 'equals' as const, value: 'z' }],
    };
    const visible = (a: string, b: string, c: string) => evaluateFieldConditions([show(when)], { a, b, c }).visible;
    // The whole truth table: base, and, or.
    expect(visible('x', 'y', 'z')).toBe(true);
    expect(visible('x', 'y', '-')).toBe(true);
    expect(visible('x', '-', 'z')).toBe(true);
    expect(visible('x', '-', '-')).toBe(false);
    expect(visible('-', 'y', 'z')).toBe(true);
    expect(visible('-', 'y', '-')).toBe(false);
    expect(visible('-', '-', 'z')).toBe(true);
    expect(visible('-', '-', '-')).toBe(false);
  });

  it('nests to arbitrary depth', () => {
    const when = {
      field: 'a',
      operator: 'equals' as const,
      value: 'x',
      and: [
        {
          field: 'b',
          operator: 'equals' as const,
          value: 'y',
          or: [{ field: 'c', operator: 'equals' as const, value: 'z' }],
        },
      ],
    };
    expect(evaluateFieldConditions([show(when)], { a: 'x', b: 'no', c: 'z' }).visible).toBe(true);
    expect(evaluateFieldConditions([show(when)], { a: 'x', b: 'no', c: 'no' }).visible).toBe(false);
  });
});

describe('actions', () => {
  const met = { a: 'x' };

  it('show / hide', () => {
    expect(
      evaluateFieldConditions(
        [{ when: { field: 'a', operator: 'equals', value: 'x' }, then: { action: 'hide' } }],
        met
      ).visible
    ).toBe(false);
  });

  it('enable / disable', () => {
    expect(
      evaluateFieldConditions(
        [{ when: { field: 'a', operator: 'equals', value: 'x' }, then: { action: 'disable' } }],
        met
      ).disabled
    ).toBe(true);
  });

  it('setValue exposes a value override', () => {
    expect(
      evaluateFieldConditions(
        [
          {
            when: { field: 'a', operator: 'equals', value: 'x' },
            then: { action: 'setValue', value: 42 },
          },
        ],
        met
      ).valueOverride
    ).toBe(42);
  });

  it('setProps merges across rules', () => {
    const result = evaluateFieldConditions(
      [
        {
          when: { field: 'a', operator: 'equals', value: 'x' },
          then: { action: 'setProps', props: { label: 'One' } },
        },
        {
          when: { field: 'a', operator: 'isNotEmpty' },
          then: { action: 'setProps', props: { placeholder: 'Two' } },
        },
      ],
      met
    );
    expect(result.propsOverride).toEqual({ label: 'One', placeholder: 'Two' });
  });

  it('runs the else branch when the condition fails', () => {
    const result = evaluateFieldConditions(
      [
        {
          when: { field: 'a', operator: 'equals', value: 'nope' },
          then: { action: 'show' },
          else: { action: 'disable' },
        },
      ],
      met
    );
    expect(result.disabled).toBe(true);
  });

  it('later rules win over earlier ones', () => {
    const result = evaluateFieldConditions(
      [
        { when: { field: 'a', operator: 'isNotEmpty' }, then: { action: 'hide' } },
        { when: { field: 'a', operator: 'equals', value: 'x' }, then: { action: 'show' } },
      ],
      met
    );
    expect(result.visible).toBe(true);
  });

  it('defaults to visible and enabled with no conditions', () => {
    expect(evaluateFieldConditions(undefined, {})).toEqual({ visible: true, disabled: false });
    expect(evaluateFieldConditions([], {})).toEqual({ visible: true, disabled: false });
  });
});

describe('reference resolution', () => {
  it('resolves a rule written against a field id to the value key', () => {
    // Conditions authored before names existed reference ids; `resolveRef`
    // maps them onto the key the store actually uses.
    const resolveRef = (ref: string) => (ref === 'field-123' ? 'email' : ref);

    const result = evaluateFieldConditions(
      [show({ field: 'field-123', operator: 'equals', value: 'ada@example.com' })],
      { email: 'ada@example.com' },
      resolveRef
    );
    expect(result.visible).toBe(true);
  });

  it('applies the resolver inside nested groups too', () => {
    const resolveRef = (ref: string) => (ref === 'id-b' ? 'b' : ref);
    const result = evaluateFieldConditions(
      [
        show({
          field: 'a',
          operator: 'equals',
          value: 'x',
          and: [{ field: 'id-b', operator: 'equals', value: 'y' }],
        }),
      ],
      { a: 'x', b: 'y' },
      resolveRef
    );
    expect(result.visible).toBe(true);
  });
});

describe('typed comparisons', () => {
  // The designer stores a condition's value as text; fields hold typed
  // values. "Agree equals true" never matched a ticked box before.
  const when = (value: unknown, operator: 'equals' | 'notEquals' | 'contains', compare: unknown) =>
    evaluateFieldConditions(
      [{ when: { field: 'f', operator, value: compare }, then: { action: 'show' }, else: { action: 'hide' } }],
      { f: value }
    ).visible;

  it('matches a boolean against "true"/"false"', () => {
    expect(when(true, 'equals', 'true')).toBe(true);
    expect(when(false, 'equals', 'true')).toBe(false);
    expect(when(false, 'notEquals', 'true')).toBe(true);
  });

  it('matches a number against the same number as text', () => {
    expect(when(1, 'equals', '1')).toBe(true);
    expect(when(1.5, 'equals', '1.50')).toBe(true);
    expect(when(1, 'equals', '2')).toBe(false);
  });

  it('does not treat empty text as zero', () => {
    expect(when(0, 'equals', '')).toBe(false);
  });

  it('finds a typed item in a list', () => {
    expect(when([1, 2], 'contains', '2')).toBe(true);
  });
});

describe('a rule without else implies the inverse when unmet (CORE-04)', () => {
  // The designer's "Add rule" writes `then` and no `else`. `show` only ever set
  // visibility to true — the starting value — so "Show Team size when plan is
  // team" never hid anything, and `enable` never disabled anything.
  const rule = (action: 'show' | 'hide' | 'enable' | 'disable', otherwise?: 'show' | 'hide' | 'enable' | 'disable') => ({
    when: { field: 'plan', operator: 'equals' as const, value: 'team' },
    then: { action },
    ...(otherwise ? { else: { action: otherwise } } : {}),
  });
  const state = (conditions: ConditionalRule[], plan: string) => {
    const { visible, disabled } = evaluateFieldConditions(conditions, { plan });
    return { visible, disabled };
  };

  // [action, condition met, expected visible, expected disabled]
  const truthTable: Array<['show' | 'hide' | 'enable' | 'disable', boolean, boolean, boolean]> = [
    ['show', true, true, false],
    ['show', false, false, false],
    ['hide', true, false, false],
    ['hide', false, true, false],
    ['enable', true, true, false],
    ['enable', false, true, true],
    ['disable', true, true, true],
    ['disable', false, true, false],
  ];

  it.each(truthTable)('%s, condition met: %s → visible %s, disabled %s', (action, met, visible, disabled) => {
    expect(state([rule(action)], met ? 'team' : 'solo')).toEqual({ visible, disabled });
  });

  const inverse = { show: 'hide', hide: 'show', enable: 'disable', disable: 'enable' } as const;
  it.each(truthTable)(
    '%s with its inverse as else, condition met: %s → visible %s, disabled %s',
    (action, met, visible, disabled) => {
      expect(state([rule(action, inverse[action])], met ? 'team' : 'solo')).toEqual({ visible, disabled });
    }
  );

  it('the designer’s own rule (probe C1): Team size is hidden for plan "solo"', () => {
    // Exactly what PropertiesPanel's addConditionalRule writes.
    const designerRule: ConditionalRule = {
      when: { field: 'plan', operator: 'equals', value: 'team' },
      then: { action: 'show' },
    };
    expect(evaluateFieldConditions([designerRule], { plan: 'solo' }).visible).toBe(false);
    expect(evaluateFieldConditions([designerRule], { plan: 'team' }).visible).toBe(true);
  });

  it('an explicit else replaces the implied inverse', () => {
    expect(state([rule('show', 'disable')], 'solo')).toEqual({ visible: true, disabled: true });
    expect(state([rule('enable', 'hide')], 'solo')).toEqual({ visible: false, disabled: false });
  });

  it('several "show when" rules are alternatives: any one shows the field', () => {
    const either: ConditionalRule[] = [
      { when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' } },
      { when: { field: 'plan', operator: 'equals', value: 'enterprise' }, then: { action: 'show' } },
    ];
    expect(evaluateFieldConditions(either, { plan: 'team' }).visible).toBe(true);
    expect(evaluateFieldConditions(either, { plan: 'enterprise' }).visible).toBe(true);
    expect(evaluateFieldConditions(either, { plan: 'solo' }).visible).toBe(false);
  });

  it('a "hide when" rule still narrows a "show when" rule', () => {
    const rules: ConditionalRule[] = [
      { when: { field: 'plan', operator: 'equals', value: 'team' }, then: { action: 'show' } },
      { when: { field: 'seats', operator: 'gt', value: 50 }, then: { action: 'hide' } },
    ];
    expect(evaluateFieldConditions(rules, { plan: 'team', seats: 10 }).visible).toBe(true);
    expect(evaluateFieldConditions(rules, { plan: 'team', seats: 90 }).visible).toBe(false);
    expect(evaluateFieldConditions(rules, { plan: 'solo', seats: 10 }).visible).toBe(false);
  });

  it('an unfinished "show" rule hides nothing', () => {
    expect(
      evaluateFieldConditions(
        [{ when: { field: '', operator: 'equals', value: '' }, then: { action: 'show' } }],
        {}
      ).visible
    ).toBe(true);
  });
});

describe('ordering comparisons (CORE-25)', () => {
  const when = (operator: 'greaterThan' | 'lessThan' | 'greaterThanOrEquals' | 'lessThanOrEquals', value: unknown) =>
    show({ field: 'v', operator, value });
  const visible = (rule: ReturnType<typeof when>, v: unknown) => evaluateFieldConditions([rule], { v }).visible;

  it('compare dates as dates', () => {
    // Number('2026-06-01') is NaN, so "after this date" never matched.
    expect(visible(when('greaterThan', '2026-01-01'), '2026-06-01')).toBe(true);
    expect(visible(when('greaterThan', '2026-06-01'), '2026-01-01')).toBe(false);
    expect(visible(when('lessThanOrEquals', '2026-06-01'), '2026-06-01')).toBe(true);
    expect(visible(when('greaterThan', '2026-06-01'), '2026-06-01T09:30')).toBe(true);
  });

  it('compare against today', () => {
    expect(visible(when('lessThan', 'today'), '2000-01-01')).toBe(true);
    expect(visible(when('greaterThan', 'today'), '2000-01-01')).toBe(false);
  });

  it('do not read an empty value as 0', () => {
    expect(visible(when('lessThan', 5), '')).toBe(false);
    expect(visible(when('lessThan', 5), undefined)).toBe(false);
    expect(visible(when('lessThan', 5), 3)).toBe(true);
    expect(visible(when('greaterThanOrEquals', 0), '0')).toBe(true);
  });
});

describe('isEmpty (CORE-25)', () => {
  const empty = (v: unknown) => evaluateFieldConditions([show({ field: 'v', operator: 'isEmpty' })], { v }).visible;

  it('counts a range with neither end as empty', () => {
    expect(empty({ start: '', end: '' })).toBe(true);
    expect(empty({ start: '2026-01-01', end: '' })).toBe(false);
  });

  it('counts false as an answer', () => {
    expect(empty(false)).toBe(false);
    expect(empty('')).toBe(true);
    expect(empty([])).toBe(true);
  });
});
