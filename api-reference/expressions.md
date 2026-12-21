# @kraftwizard/expressions API reference

Safe expression evaluation for KraftWizard computed fields — no eval, no Function constructor, CSP-friendly

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/expressions`](#kraftwizardexpressions)
- [`@kraftwizard/expressions/checks`](#kraftwizardexpressionschecks)

## `@kraftwizard/expressions`

### addedFunctionNames

*const*

Functions added after the first release, which aren't reserved as step IDs (see `builtInFunctionNames`).

```ts
const addedFunctionNames: readonly string[];
```

### builtInFunctionNames

*const*

Names reserved since the first release: a workflow step can't take one as
its ID. Functions added later aren't reserved, so a definition that already
uses one as a step ID stays valid — there the step wins, and the function
isn't available. Use `functionNames` for every name an expression may
call.

```ts
const builtInFunctionNames: readonly string[];
```

### builtInFunctions

*const*

```ts
const builtInFunctions: Record<string, (...args: never[]) => unknown>;
```

### builtInPipes

*const*

The pipes, by name. A pipe is sugar for the function of the same name with
the value on its left first — `x | lower` is `lower(x)` — and these are
those very functions. Four pipes shipped with behaviour of their own and
keep it, so no template changes what it renders:

- `| count` is 1 for a single non-empty value (`count(x)` counts lists only);
- `| join` separates with `", "` (`join(list)` with `","`);
- `| currency` defaults to EUR (`formatCurrency(x)` to USD);
- `| number` is `toNumber(x)`.

Any other function in the scope is a pipe too: `x | substring:0, 3` is
`substring(x, 0, 3)`.

```ts
const builtInPipes: Record<string, Pipe>;
```

### collectDependencies

*function*

Field references an expression reads, for dependency tracking.

Walks the AST for identifiers and `values['x']` lookups rather than
pattern-matching the source text, so it is not fooled by identifiers
appearing inside string literals.

```ts
function collectDependencies(expression: string, options?: {
    pipes?: boolean;
}): string[];
```

### evaluateAst

*function*

Evaluate a parsed expression against a scope.

The grammar has no loops and no assignment, so evaluation terminates
structurally; the depth and step budgets guard against pathological input
rather than non-termination.

```ts
function evaluateAst(node: Expression, options?: EvaluateOptions): unknown;
```

### evaluateExpression

*function*

Evaluate an expression against a form's values.

Field values are exposed both as bare identifiers (`subtotal * 1.2`) and
under `values` (`values['line-1']`), so an expression can reference a field
whose name is not a valid identifier.

```ts
function evaluateExpression(expression: string, context?: ExpressionContext): unknown;
```

### EvaluateOptions

*interface*

```ts
interface EvaluateOptions {
    scope?: Record<string, unknown>;
    maxSteps?: number;
    maxTimeMs?: number;
}
```

### evaluatePipeline

*function*

Evaluate an expression with pipes. The value and every pipe's arguments
share one step and time budget, and each pipe is a step of its own: a
chain can't run longer, or do more, than one expression may.

```ts
function evaluatePipeline(source: string, options?: PipelineOptions): unknown;
```

### ExpressionContext

*interface*

```ts
interface ExpressionContext {
    values?: Record<string, unknown>;
    self?: unknown;
    extras?: Record<string, unknown>;
    pipes?: boolean;
}
```

### ExpressionError

*class*

```ts
class ExpressionError extends Error {
    constructor(message: string);
}
```

### ExpressionEvaluateOptions

*interface*

```ts
interface ExpressionEvaluateOptions {
    scope?: Record<string, unknown>;
    maxSteps?: number;
    maxTimeMs?: number;
}
```

### expressionGrammar

*const*

Everything the interpreter accepts, from the same sets it checks against,
so the published grammar can't drift from the code (TRU-02).

```ts
const expressionGrammar: Readonly<{
    nodes: readonly string[];
    unaryOperators: readonly string[];
    binaryOperators: readonly string[];
    forbiddenNames: readonly string[];
    limits: Readonly<{
        depth: 256;
        steps: 10000;
        timeMs: 100;
        stringLength: 1000000;
        arrayLength: 100000;
        exponent: 1000;
    }>;
}>;
```

### expressionIssues

*function*

Problems in one expression with pipes, as written inside `{{ }}` or a condition.

```ts
function expressionIssues(source: string, options?: TemplateCheckOptions, index?: number): TemplateIssue[];
```

### ExpressionNode

*interface*

Any node; `type` says which.

```ts
interface ExpressionNode {
    type: string;
    [key: string]: ExpressionValue | Expression | Array<ExpressionValue | Expression>;
}
```

### expressionPaths

*function*

The data paths an expression with pipes reads: `form.workEmail`,
`score.value`, `vars.total`. Function names aren't paths; a computed
member (`list[0]`) ends the path.

```ts
function expressionPaths(source: string): string[];
```

### ExpressionValue

*type*

What a node's properties may hold besides other nodes.

```ts
type ExpressionValue = string | number | boolean | RegExp | null | undefined | object;
```

### functionNames

*const*

Every name an expression may call.

```ts
const functionNames: readonly string[];
```

### parse

*function*

Parse an expression into an AST. Throws `ExpressionError` on bad syntax.

```ts
function parse(expression: string): Expression;
```

### parseTemplate

*function*

A template's text and `{{ }}` parts. Throws on an unclosed `{{` or an empty
one; the parts themselves aren't parsed here.

```ts
function parseTemplate(text: string): TemplatePart[];
```

### Pipe

*type*

A pipe: the value on its left, then the arguments after `:`.

```ts
type Pipe = (value: unknown, ...args: unknown[]) => unknown;
```

### PipeCall

*interface*

```ts
interface PipeCall {
    name: string;
    args: string[];
}
```

### Pipeline

*interface*

```ts
interface Pipeline {
    expression: string;
    pipes: PipeCall[];
}
```

### PipelineOptions

*interface*

```ts
interface PipelineOptions extends EvaluateOptions {
    pipes?: Record<string, Pipe>;
}
```

### renderTemplate

*function*

A template rendered to text.

```ts
function renderTemplate(text: string, options?: TemplateOptions): string;
```

### splitPipeline

*function*

The expression and the pipes applied to it. Throws on a malformed pipe.

```ts
function splitPipeline(source: string): Pipeline;
```

### TemplateCheckOptions

*interface*

```ts
interface TemplateCheckOptions {
    functions?: Iterable<string>;
    pipes?: Iterable<string>;
}
```

### TemplateIssue

*interface*

```ts
interface TemplateIssue {
    code: TemplateIssueCode;
    message: string;
    index: number;
}
```

### TemplateIssueCode

*type*

```ts
type TemplateIssueCode = 'template.unclosed' | 'template.empty' | 'template.syntax' | 'template.function' | 'template.pipe';
```

### templateIssues

*function*

Problems in a template, without evaluating it.

```ts
function templateIssues(text: string, options?: TemplateCheckOptions): TemplateIssue[];
```

### TemplateOptions

*interface*

```ts
interface TemplateOptions extends PipelineOptions {
    stringify?: (value: unknown) => string;
    maxRenderMs?: number;
}
```

### TemplatePart

*type*

```ts
type TemplatePart = {
    kind: 'text';
    text: string;
} | {
    kind: 'expression';
    source: string;
    start: number;
    end: number;
};
```

### templatePaths

*function*

Every data path a template reads.

```ts
function templatePaths(text: string): string[];
```

### templateValue

*function*

A template's value. A template that is exactly one `{{ }}` keeps the
value's type — a list stays a list — and anything else renders to text.

```ts
function templateValue(text: string, options?: TemplateOptions): unknown;
```

### tryEvaluate

*function*

Evaluate without throwing.

A computed field with a broken expression should not take the whole form
down, so the caller decides what a failure means.

```ts
function tryEvaluate(expression: string, context?: ExpressionContext, fallback?: unknown): {
    ok: true;
    value: unknown;
} | {
    ok: false;
    error: string;
    value: unknown;
};
```

### workflowFunctions

*const*

Kept for compatibility: `domain` is a built-in function now, like every
other workflow addition (MAP-04). Spreading this into a scope is harmless.

```ts
const workflowFunctions: Record<string, (...args: never[]) => unknown>;
```

## `@kraftwizard/expressions/checks`

### ExpressionIssue

*interface*

```ts
interface ExpressionIssue {
    path: string;
    code: 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name';
    severity: 'error' | 'warning';
    message: string;
}
```

### schemaExpressionIssues

*function*

What is wrong with a schema's expressions, for `validateSchema`'s
`expressions` option: it doesn't parse; `^`, which is XOR here, written for
a power (`**`); a function that doesn't exist; `sum(a, b)`, which ignores
`b`; or a name no field holds. Core reads no expressions, so these checks
come from this package, in an entry of their own: forms that only evaluate
expressions don't carry them.

```ts
import { schemaExpressionIssues } from '@kraftwizard/expressions/checks';

validateSchema(schema, { expressions: schemaExpressionIssues });
```

```ts
function schemaExpressionIssues(schema: unknown): ExpressionIssue[];
```
