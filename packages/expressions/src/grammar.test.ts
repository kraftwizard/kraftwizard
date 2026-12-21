import { describe, expect, it } from 'vitest';
import { evaluateAst, expressionGrammar, parse } from './index';

const run = (source: string, scope: Record<string, unknown> = {}) => evaluateAst(parse(source), { scope });

describe('the published grammar (TRU-02)', () => {
  it('evaluates every binary and unary operator it lists', () => {
    for (const op of expressionGrammar.binaryOperators) expect(() => run(`6 ${op} 3`), op).not.toThrow();
    for (const op of expressionGrammar.unaryOperators) expect(() => run(`${op}1`), op).not.toThrow();
  });

  it('rejects an operator the parser knows but the grammar leaves out', () => {
    // `>>>` parses, but isn't in the grammar.
    expect(() => run('8 >>> 1')).toThrow(/Unsupported operator/);
  });

  it('evaluates an example of every node type it lists, and refuses the forbidden names', () => {
    const examples: Record<string, string> = {
      Literal: '1',
      Identifier: 'a',
      MemberExpression: 'a.b',
      CallExpression: 'f(1)',
      UnaryExpression: '-1',
      BinaryExpression: '1 + 1',
      ConditionalExpression: 'a ? 1 : 2',
      ArrayExpression: '[1, 2]',
    };
    expect([...expressionGrammar.nodes].sort()).toEqual(Object.keys(examples).sort());
    for (const [node, source] of Object.entries(examples)) expect(() => run(source, { a: { b: 1 }, f: (x: number) => x }), node).not.toThrow();
    for (const name of expressionGrammar.forbiddenNames) expect(() => run(`a.${name}`, { a: {} })).toThrow(/not allowed/);
  });
});
