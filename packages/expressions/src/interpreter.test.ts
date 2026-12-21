import { describe, it, expect, vi } from 'vitest';
import { evaluateExpression, tryEvaluate, collectDependencies, renderTemplate } from './index';
import { ExpressionError, evaluateAst, parse } from './interpreter';

describe('evaluation', () => {
  it('does arithmetic with correct precedence', () => {
    expect(evaluateExpression('2 + 3 * 4')).toBe(14);
    expect(evaluateExpression('(2 + 3) * 4')).toBe(20);
  });

  it('reads field values as bare identifiers', () => {
    const values = { subtotal: 100, taxRate: 0.2 };
    expect(evaluateExpression('subtotal * (1 + taxRate)', { values })).toBeCloseTo(120);
  });

  it('reads fields whose names are not valid identifiers, via values[...]', () => {
    const values = { 'line-item-1': 42 };
    expect(evaluateExpression("values['line-item-1'] * 2", { values })).toBe(84);
  });

  it('exposes the field own value as self', () => {
    expect(evaluateExpression('self * 3', { self: 7 })).toBe(21);
  });

  it('treats an unknown identifier as undefined rather than throwing', () => {
    // A computed field may reference a field the user has not filled in yet.
    expect(evaluateExpression('missingField')).toBeUndefined();
  });

  it('supports conditionals and comparisons', () => {
    const values = { age: 20 };
    expect(evaluateExpression("age >= 18 ? 'adult' : 'minor'", { values })).toBe('adult');
  });

  it('short-circuits && and ||', () => {
    const sideEffect = vi.fn(() => 'called');
    const extras = { sideEffect };

    expect(evaluateExpression('false && sideEffect()', { extras })).toBe(false);
    expect(sideEffect).not.toHaveBeenCalled();

    expect(evaluateExpression('true || sideEffect()', { extras })).toBe(true);
    expect(sideEffect).not.toHaveBeenCalled();
  });

  it('supports ?? for null coalescing', () => {
    expect(evaluateExpression('missing ?? 5')).toBe(5);
  });
});

describe('built-in functions', () => {
  it('aggregates arrays', () => {
    const values = { scores: [1, 2, 3, 4] };
    expect(evaluateExpression('sum(scores)', { values })).toBe(10);
    expect(evaluateExpression('avg(scores)', { values })).toBe(2.5);
    expect(evaluateExpression('count(scores)', { values })).toBe(4);
  });

  it('takes the smallest and largest of a list as of arguments', () => {
    // `max(scores)` read the list as one number, 0.
    const values = { scores: [3, '7', 1], more: [9] };
    expect(evaluateExpression('max(scores)', { values })).toBe(7);
    expect(evaluateExpression('min(scores)', { values })).toBe(1);
    expect(evaluateExpression('max(scores, more, 2)', { values })).toBe(9);
    expect(evaluateExpression('min(4, 2, 8)')).toBe(2);
    expect(evaluateExpression('max([])')).toBe(0);
    const long = Array.from({ length: 100_000 }, (_, i) => i);
    expect(evaluateExpression('max(long)', { values: { long } })).toBe(99_999);
  });

  it('handles strings', () => {
    const values = { first: 'Ada', last: 'Lovelace' };
    expect(evaluateExpression("concat(first, ' ', last)", { values })).toBe('Ada Lovelace');
    expect(evaluateExpression('upper(first)', { values })).toBe('ADA');
    expect(evaluateExpression('len(last)', { values })).toBe(8);
  });

  it('rounds to a given precision', () => {
    expect(evaluateExpression('round(3.14159, 2)')).toBe(3.14);
  });

  it('rejects a function that is not allowlisted', () => {
    expect(() => evaluateExpression('fetch("http://evil.test")')).toThrow(ExpressionError);
  });
});

describe('sandbox', () => {
  // The entire point of this package: an expression comes from schema JSON,
  // which may come from a database, an API, or another user's form.

  it('cannot reach the Function constructor', () => {
    expect(() => evaluateExpression('constructor')).toThrow(/not allowed/);
    expect(() => evaluateExpression('self.constructor', { self: {} })).toThrow(/not allowed/);
  });

  it('cannot reach __proto__ or prototype', () => {
    expect(() => evaluateExpression('self.__proto__', { self: {} })).toThrow(/not allowed/);
    expect(() => evaluateExpression('self.prototype', { self: {} })).toThrow(/not allowed/);
  });

  it('blocks the classic constructor escape', () => {
    // Rejected at the call site — only a bare allowlisted name may be called,
    // so the chain is stopped before `constructor` is even read.
    expect(() =>
      evaluateExpression("self.constructor.constructor('return process')()", { self: {} })
    ).toThrow(ExpressionError);
  });

  it('rejects method calls, which are the route to prototype access', () => {
    expect(() => evaluateExpression("self.toString()", { self: {} })).toThrow(
      /Only direct calls/
    );
  });

  it('rejects assignment', () => {
    expect(() => evaluateExpression('x = 1')).toThrow(ExpressionError);
  });

  it('rejects function and arrow literals', () => {
    expect(() => evaluateExpression('() => 1')).toThrow(ExpressionError);
    expect(() => evaluateExpression('function () { return 1 }')).toThrow(ExpressionError);
  });

  it('rejects `new`', () => {
    expect(() => evaluateExpression('new Date()')).toThrow(ExpressionError);
  });

  it('does not expose globals', () => {
    // These resolve to undefined (unknown identifier), never to the real thing.
    expect(evaluateExpression('globalThis')).toBeUndefined();
    expect(evaluateExpression('process')).toBeUndefined();
    expect(evaluateExpression('window')).toBeUndefined();
    expect(evaluateExpression('require')).toBeUndefined();
  });

  it('bounds nesting depth', () => {
    // Redundant parentheses are folded away by the parser, so genuine nesting
    // is needed to exercise the guard.
    const deep = 'abs('.repeat(300) + '1' + ')'.repeat(300);
    expect(() => evaluateExpression(deep)).toThrow(/nests deeper/);
  });

  it('allows ordinary long arithmetic chains', () => {
    // jsep left-nests binary operators, so `a + b + c` is already 3 levels.
    // A 100-term sum must not be mistaken for pathological nesting.
    const wide = Array.from({ length: 100 }, (_, i) => i).join(' + ');
    expect(evaluateExpression(wide)).toBe(4950);
  });

  it('bounds evaluation steps', () => {
    const wide = Array.from({ length: 100 }, (_, i) => i).join(' + ');
    // The step budget is independent of depth; a tiny budget trips it.
    expect(() => evaluateAst(parse(wide), { maxSteps: 10 })).toThrow(/evaluation steps/);
  });

  it('reports a parse failure as an ExpressionError', () => {
    expect(() => evaluateExpression('2 +')).toThrow(ExpressionError);
  });
});

describe('names inherited from Object.prototype', () => {
  // The scope is a plain object, so looking names up with `in` answered to all
  // of Object.prototype: `valueOf` evaluated to a native function, and
  // `constructor(1)` called the global `Object`.
  const inherited = [
    'valueOf',
    'hasOwnProperty',
    'isPrototypeOf',
    'propertyIsEnumerable',
    'toLocaleString',
    '__defineGetter__',
    '__defineSetter__',
    '__lookupGetter__',
    '__lookupSetter__',
  ];

  it.each(inherited)('resolves %s to undefined', (name) => {
    expect(evaluateExpression(name)).toBeUndefined();
  });

  it.each(inherited)('refuses to call %s', (name) => {
    expect(() => evaluateExpression(`${name}('x')`)).toThrow(/Unknown function/);
  });

  it('refuses to call constructor, rather than calling Object', () => {
    expect(() => evaluateExpression('constructor(1)')).toThrow(/not allowed/);
  });

  it('applies to a scope passed straight to evaluateAst', () => {
    expect(evaluateAst(parse('valueOf'), { scope: {} })).toBeUndefined();
    expect(() => evaluateAst(parse('valueOf()'), { scope: {} })).toThrow(/Unknown function/);
  });

  it('still resolves own properties with those names', () => {
    expect(evaluateExpression('toString(5)')).toBe('5'); // a real built-in
    expect(evaluateExpression('valueOf * 2', { values: { valueOf: 21 } })).toBe(42);
  });

  it('does not hand out inherited methods through member access', () => {
    const values = { items: [1, 2], name: 'Ada' };
    expect(evaluateExpression('items.map', { values })).toBeUndefined();
    expect(evaluateExpression('name.toUpperCase', { values })).toBeUndefined();
    expect(evaluateExpression('self.toString', { self: {} })).toBeUndefined();
    expect(evaluateExpression('upper.call')).toBeUndefined();
  });

  it('still reads own properties and inherited data through member access', () => {
    class Upload {
      get size() {
        return 2048;
      }
    }
    const values = { items: [1, 2], name: 'Ada', upload: new Upload() };
    expect(evaluateExpression('items.length + items[1]', { values })).toBe(4);
    expect(evaluateExpression('name.length', { values })).toBe(3);
    expect(evaluateExpression('upload.size', { values })).toBe(2048);
  });
});

describe('tryEvaluate', () => {
  it('returns ok with the value on success', () => {
    expect(tryEvaluate('1 + 1')).toEqual({ ok: true, value: 2 });
  });

  it('returns the fallback instead of throwing', () => {
    const result = tryEvaluate('new Date()', {}, 'fallback');
    expect(result.ok).toBe(false);
    expect(result.value).toBe('fallback');
  });
});

describe('collectDependencies', () => {
  it('finds bare field references', () => {
    expect(collectDependencies('subtotal * (1 + taxRate)').sort()).toEqual([
      'subtotal',
      'taxRate',
    ]);
  });

  it('finds values[...] references', () => {
    expect(collectDependencies("values['line-1'] + values.line2").sort()).toEqual([
      'line-1',
      'line2',
    ]);
  });

  it('does not treat built-in functions as dependencies', () => {
    expect(collectDependencies('sum(scores)')).toEqual(['scores']);
  });

  it('reports fields named like Object.prototype members', () => {
    expect(collectDependencies('valueOf + hasOwnProperty').sort()).toEqual([
      'hasOwnProperty',
      'valueOf',
    ]);
  });

  it('is not fooled by identifiers inside string literals', () => {
    // A regex-based scanner would wrongly report `total` here.
    expect(collectDependencies("concat('total', amount)")).toEqual(['amount']);
  });

  it('returns nothing for an unparseable expression', () => {
    expect(collectDependencies('2 +')).toEqual([]);
  });
});

describe('parsing once (wave 3)', () => {
  it('gives back the same tree for an expression parsed before', () => {
    const first = parse('price * qty + 1');
    expect(parse('price * qty + 1')).toBe(first);
    // Keyed by the exact text: another spelling is parsed for itself.
    expect(parse('price*qty+1')).not.toBe(first);
  });

  it('keeps at most 500, clearing when full', async () => {
    // A fresh copy of the module, so its cache starts empty.
    vi.resetModules();
    const fresh = await import('./interpreter');
    const first = fresh.parse('keep + 1');
    for (let i = 0; i < 499; i++) fresh.parse(`n + ${i}`);
    // 500 held, the first among them.
    expect(fresh.parse('keep + 1')).toBe(first);
    fresh.parse('one more');
    // Full, so cleared: parsed afresh, equal but not the same.
    const again = fresh.parse('keep + 1');
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });

  it('is never changed by what reads it, so the shared tree stays as parsed', () => {
    const sources = ['a + b * 2', 'items[0].price ?? 0', "upper(name) + ' ' + $('first name')", 'cond ? x : -y', '[1, 2, 3]', 'f(g(1), h)'];
    const values = { a: 1, b: 2, items: [{ price: 3 }], name: 'ada', 'first name': 'Ada', cond: true, x: 1, y: 2, h: 3 };
    for (const source of sources) {
      const tree = parse(source);
      const before = structuredClone(tree);
      try {
        evaluateExpression(source, { values, extras: { f: () => 1, g: () => 1, $: () => 1 } });
      } catch {
        // A failing evaluation must not change the tree either.
      }
      collectDependencies(source);
      collectDependencies(source, { pipes: true });
      try {
        evaluateExpression(`${source} | upper`, { values, pipes: true });
      } catch {
        // As above.
      }
      try {
        renderTemplate(`{{ ${source} }}`, { scope: values });
      } catch {
        // As above.
      }
      expect(parse(source), source).toBe(tree);
      expect(tree, source).toEqual(before);
    }
  });

  it('applies the limits to each evaluation, a cached tree’s included', () => {
    const tree = parse('1 + 2 + 3 + 4');
    expect(evaluateAst(tree)).toBe(10);
    expect(() => evaluateAst(parse('1 + 2 + 3 + 4'), { maxSteps: 2 })).toThrow(ExpressionError);
    expect(evaluateAst(parse('1 + 2 + 3 + 4'))).toBe(10);
  });

  it('still refuses what doesn’t parse, every time', () => {
    expect(() => parse('1 +')).toThrow(ExpressionError);
    expect(() => parse('1 +')).toThrow(ExpressionError);
  });
});

describe('worksheet maths', () => {
  const rows = [{ add: 2, a: 'x' }, { add: 4.5 }, { add: null }, { add: '' }, {}, null, { add: '3' }];

  it('adds one column of rows, where sum(rows) reads each row as 0', () => {
    expect(evaluateExpression('sumOf(rows, "add")', { values: { rows } })).toBe(9.5);
    expect(evaluateExpression('sum(rows)', { values: { rows } })).toBe(0);
    expect(evaluateExpression('sumOf(rows, "none")', { values: { rows } })).toBe(0);
    expect(evaluateExpression('sumOf(missing, "add")')).toBe(0);
    expect(evaluateExpression('sumOf(rows, "constructor")', { values: { rows } })).toBe(0);
  });

  it('takes logarithms and powers of e', () => {
    expect(evaluateExpression('log(exp(2))')).toBeCloseTo(2, 10);
    expect(evaluateExpression('log10(1000)')).toBeCloseTo(3, 10);
  });

  it('finds the median and sample deviation of a list or of arguments, blanks left out', () => {
    expect(evaluateExpression('median(list)', { values: { list: [5, null, 1, '', 3] } })).toBe(3);
    expect(evaluateExpression('median(1, 2, 3, 10)')).toBe(2.5);
    expect(evaluateExpression('median([])')).toBe(0);
    // By hand: mean 5, squares 9 + 1 + 1 + 9 = 20, 20 / 3, root.
    expect(evaluateExpression('stdev(2, 4, 6, 8)')).toBeCloseTo(Math.sqrt(20 / 3), 10);
    expect(evaluateExpression('stdev(list)', { values: { list: [2, null, 4, 6, 8, ''] } })).toBeCloseTo(Math.sqrt(20 / 3), 10);
    expect(evaluateExpression('stdev(5)')).toBe(0);
  });

  it('writes a number with fixed decimals, as text', () => {
    expect(evaluateExpression('fixed(2.5, 2)')).toBe('2.50');
    expect(evaluateExpression('fixed(1234.5678, 1)')).toBe('1234.6');
    expect(evaluateExpression('fixed(3)')).toBe('3');
    expect(evaluateExpression('fixed(1, 99)')).toHaveLength(22);
  });

  it('keeps ** as power and ^ as XOR, which is why a worksheet must not write ^', () => {
    expect(evaluateExpression('(95 / 50) ** 2')).toBeCloseTo(3.61, 10);
    expect(evaluateExpression('2 ^ 3')).toBe(1);
  });
});
