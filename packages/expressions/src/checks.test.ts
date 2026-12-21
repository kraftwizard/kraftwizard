import { describe, it, expect } from 'vitest';
import { schemaExpressionIssues } from './checks';

/**
 * A schema's expressions checked before anyone fills the form in: a formula
 * that doesn't parse, `^` written for a power (it is XOR here, so `x ^ 2` was
 * quietly wrong), a function or field that doesn't exist.
 */

const form = (expression: string, extra: object = {}) => ({
  id: 'f',
  version: '1',
  ...extra,
  fields: [
    { id: 'x', name: 'diameter', type: 'number' },
    { id: 'readings', name: 'readings', type: 'table', props: { columns: [{ id: 'amps' }, { id: 'by' }, { id: 'add', kind: 'computed', expression: 'amps * by' }] } },
    { id: 'box', type: 'container', children: [{ id: 'q', name: 'q', type: 'number', computed: { expression } }] },
  ],
});
const codes = (schema: unknown) => schemaExpressionIssues(schema).map((issue) => `${issue.severity}:${issue.code}`);

describe('schemaExpressionIssues', () => {
  it('passes what is right, by name, by id, a table’s column and $()', () => {
    expect(schemaExpressionIssues(form('sumOf(readings, "add") * 900 * (95 / diameter) ** 2 + x + values.diameter + round(self) + $("diameter")'))).toEqual([]);
  });

  it('finds what doesn’t parse, and says where', () => {
    const [issue] = schemaExpressionIssues(form('diameter *'));
    expect(issue).toMatchObject({ code: 'expression-syntax', severity: 'error', path: 'fields[2].children[0].computed.expression' });
  });

  it('refuses ^ with the power it meant', () => {
    const [issue] = schemaExpressionIssues(form('(95 / diameter) ^ 2'));
    expect(issue).toMatchObject({ code: 'expression-xor', severity: 'error' });
    expect(issue.message).toContain('**');
  });

  it('refuses a function that doesn’t exist, and sum() of two things', () => {
    expect(codes(form('average(readings)'))).toEqual(['error:expression-function']);
    expect(codes(form('sum(diameter, 2)'))).toEqual(['error:expression-arguments']);
  });

  it('warns of a name no field holds, and a column a table doesn’t have', () => {
    expect(codes(form('diameterr + 1'))).toEqual(['warning:expression-name']);
    expect(codes(form('sumOf(readings, "nope")'))).toEqual(['warning:expression-name']);
  });

  it('checks a table’s computed columns, which read their row', () => {
    const schema = form('1');
    (schema.fields[1].props!.columns as Array<Record<string, unknown>>)[2].expression = 'amps ^ by';
    expect(schemaExpressionIssues(schema)[0]).toMatchObject({ code: 'expression-xor', path: 'fields[1].props.columns[2].expression' });
    (schema.fields[1].props!.columns as Array<Record<string, unknown>>)[2].expression = 'amps * nothing';
    expect(codes(schema)).toEqual(['warning:expression-name']);
  });

  it('reads pipes where the form has them on, and survives what isn’t a form', () => {
    expect(codes(form('diameter | round', { settings: { expressionPipes: true } }))).toEqual([]);
    expect(schemaExpressionIssues(null)).toEqual([]);
    expect(schemaExpressionIssues({ fields: 'no' })).toEqual([]);
  });
});

describe('collectDependencies', () => {
  it('reads the object of a member, not its property’s name', async () => {
    const { collectDependencies } = await import('./index');
    expect(collectDependencies('order.total + rows[0].price')).toEqual(['order', 'rows']);
    expect(collectDependencies('rows[index].price')).toEqual(['rows', 'index']);
  });
});
