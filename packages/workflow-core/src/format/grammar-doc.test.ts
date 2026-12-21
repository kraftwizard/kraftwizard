/**
 * `spec/grammar.md`, the published expression grammar, is generated
 * from the interpreter's own allowlist (`expressionGrammar`), its functions
 * and pipes, and the run namespaces, so it can't drift from the code.
 * `npm run spec:grammar` rewrites it; otherwise this fails when they differ.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtInFunctionNames, builtInPipes, expressionGrammar, workflowFunctions } from '@kraftwizard/expressions';
import { RESERVED_NAMESPACES } from './validate';

const FILE = new URL('../../spec/grammar.md', import.meta.url);
const code = (xs: readonly string[]) => xs.map((x) => `\`${x}\``).join(' ');
const n = (x: number) => x.toLocaleString('en-GB');

const NODE_EXAMPLES: Record<string, string> = {
  Literal: '`70`, `"Labs"`, `true`, `null`',
  Identifier: '`form`, `vars`',
  MemberExpression: '`form.company`, `list[0]`, `form["work email"]`',
  CallExpression: '`upper(form.name)` — a name from the function list only',
  UnaryExpression: '`!done`, `-x`',
  BinaryExpression: '`score >= 70 && plan == "pro"`',
  ConditionalExpression: '`vip ? "fast" : "normal"`',
  ArrayExpression: '`[1, 2, 3]`',
};

export function grammarDoc(): string {
  const g = expressionGrammar;
  const fns = [...new Set([...builtInFunctionNames, ...Object.keys(workflowFunctions)])].sort();
  return `# Expression grammar

> Generated from \`expressionGrammar\` in \`@kraftwizard/expressions\` — the same sets the interpreter checks — by \`npm run spec:grammar\`. Don't edit by hand.

Nothing in a workflow definition can run code. Every \`{{ }}\` and every condition is parsed by [jsep](https://github.com/EricSmekens/jsep) and then evaluated by an allowlist interpreter that accepts only what this page lists; anything else is an \`ExpressionError\`, and a step whose template fails it fails with \`expression.invalid\`.

## Templates

\`\`\`text
template   = { text | "{{" pipeline "}}" }
pipeline   = expression { "|" pipe }          (a "|" inside "||" or a string doesn't split)
pipe       = name [ ":" argument { "," argument } ]
\`\`\`

## Expressions

| Syntax node | Examples |
|---|---|
${g.nodes.map((node) => `| \`${node}\` | ${NODE_EXAMPLES[node] ?? ''} |`).join('\n')}

Anything else — assignment, \`new\`, function and arrow literals, \`this\`, template literals, sequences, \`with\`, object literals — is refused.

- **Unary operators:** ${code(g.unaryOperators)}
- **Binary operators:** ${code(g.binaryOperators)} (\`&&\`, \`||\` and \`??\` short-circuit)
- **Calls:** only a bare name that is one of the functions below. A method call such as \`x.toString()\` is refused.
- **Names:** an unknown name is \`undefined\`, not an error. Names inherited from \`Object.prototype\` (\`valueOf\`, \`hasOwnProperty\`…) are unknown, and inherited methods are never handed out.
- **Forbidden names**, as a name or a property: ${code(g.forbiddenNames)}.

## Limits

| Limit | Value |
|---|---|
| Nesting depth | ${n(g.limits.depth)} levels |
| Evaluation steps | ${n(g.limits.steps)} per expression |
| Time | ${n(g.limits.timeMs)} ms per expression |
| Text produced | ${n(g.limits.stringLength)} characters |
| List produced | ${n(g.limits.arrayLength)} items |
| Exponent | ±${n(g.limits.exponent)} |

## Functions

${code(fns)}

## Pipes

${code(Object.keys(builtInPipes).sort())}

## Names a step can read

A step's own ID and the IDs of steps before it, and these namespaces, which can't be step IDs: ${code([...RESERVED_NAMESPACES])}. \`item\` and \`index\` exist only inside a For each. \`secrets.*\` values are resolved only while a step runs and never appear in outputs, events or logs.
`;
}

describe('spec/grammar.md', () => {
  it('matches the interpreter', () => {
    const doc = grammarDoc();
    if (process.env.UPDATE_SPEC) writeFileSync(FILE, doc);
    expect(readFileSync(FILE, 'utf8')).toBe(doc);
  });
});
