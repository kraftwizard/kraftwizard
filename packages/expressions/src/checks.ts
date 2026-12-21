import { collectDependencies } from './index';
import { functionNames } from './functions';
import type { Expression } from './ast';
import { parse } from './interpreter';
import { splitPipeline } from './pipeline';

export interface ExpressionIssue {
  /** Where in the schema, e.g. `fields[2].computed.expression`. */
  path: string;
  code: 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name';
  severity: 'error' | 'warning';
  message: string;
}

type Field = { id?: unknown; name?: unknown; props?: Record<string, unknown>; computed?: { expression?: unknown }; children?: unknown };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const key = (field: Field) => String(field.name ?? field.id);

/** A table's columns, where the schema gives any. */
const columnsOf = (field: Field): Array<Record<string, unknown>> => {
  const columns = field.props?.columns;
  return Array.isArray(columns) ? columns.filter(isObject) : [];
};

function each(fields: unknown, path: string, visit: (field: Field, path: string) => void): void {
  if (!Array.isArray(fields)) return;
  fields.forEach((field, index) => {
    if (!isObject(field)) return;
    visit(field, `${path}[${index}]`);
    each(field.children, `${path}[${index}].children`, visit);
  });
}

function walk(node: unknown, visit: (node: Expression) => void): void {
  if (!isObject(node)) return;
  if (typeof node.type === 'string') visit(node as Expression);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((item) => walk(item, visit));
    else walk(value, visit);
  }
}

/**
 * What is wrong with a schema's expressions, for `validateSchema`'s
 * `expressions` option: it doesn't parse; `^`, which is XOR here, written for
 * a power (`**`); a function that doesn't exist; `sum(a, b)`, which ignores
 * `b`; or a name no field holds. Core reads no expressions, so these checks
 * come from this package, in an entry of their own: forms that only evaluate
 * expressions don't carry them.
 *
 * ```ts
 * import { schemaExpressionIssues } from '@kraftwizard/expressions/checks';
 *
 * validateSchema(schema, { expressions: schemaExpressionIssues });
 * ```
 */
export function schemaExpressionIssues(schema: unknown): ExpressionIssue[] {
  const issues: ExpressionIssue[] = [];
  if (!isObject(schema)) return issues;
  const pipes = isObject(schema.settings) && schema.settings.expressionPipes === true;
  const known = new Set(['values', 'self']);
  const tables = new Map<string, Set<string>>();
  each(schema.fields, 'fields', (field) => {
    known.add(key(field)).add(String(field.id));
    const columns = columnsOf(field);
    if (columns.length) tables.set(key(field), new Set(columns.map((column) => String(column.id))));
  });

  const check = (source: string, path: string, scope?: Set<string>) => {
    const asts: Expression[] = [];
    try {
      const parts = pipes ? splitPipeline(source) : { expression: source, pipes: [] };
      for (const part of [parts.expression, ...parts.pipes.flatMap((pipe) => pipe.args)]) asts.push(parse(part));
    } catch (error) {
      issues.push({ path, code: 'expression-syntax', severity: 'error', message: (error as Error).message });
      return;
    }
    const report = (code: ExpressionIssue['code'], message: string, severity: ExpressionIssue['severity'] = 'error') =>
      issues.push({ path, code, severity, message });
    for (const ast of asts) {
      walk(ast, (node) => {
        if (node.type === 'BinaryExpression' && node.operator === '^') {
          report('expression-xor', '^ is bitwise XOR here. Write ** for a power: x ** 2.');
        }
        if (node.type !== 'CallExpression') return;
        const name = (node.callee as Expression | undefined)?.name;
        if (typeof name !== 'string' || name === '$') return;
        const args = node.arguments as Expression[];
        if (!functionNames.includes(name)) report('expression-function', `There is no function ${name}().`);
        else if (name === 'sum' && args.length > 1) report('expression-arguments', 'sum() takes one list, and ignores the rest. Write a + b.');
        const columns = name === 'sumOf' && args[0]?.type === 'Identifier' ? tables.get(String(args[0].name)) : undefined;
        if (columns && args[1]?.type === 'Literal' && !columns.has(String(args[1].value))) {
          report('expression-name', `${String(args[0].name)} has no column "${String(args[1].value)}".`, 'warning');
        }
      });
    }
    for (const name of collectDependencies(source, { pipes })) {
      if (!known.has(name) && !scope?.has(name)) {
        report('expression-name', `No field has the id or name "${name}".`, 'warning');
      }
    }
  };

  each(schema.fields, 'fields', (field, path) => {
    const expression = field.computed?.expression;
    if (typeof expression === 'string') check(expression, `${path}.computed.expression`);
    const columns = columnsOf(field);
    const scope = new Set(columns.map((column) => String(column.id)));
    columns.forEach((column, index) => {
      if (typeof column.expression === 'string') check(column.expression, `${path}.props.columns[${index}].expression`, scope);
    });
  });
  return issues;
}
