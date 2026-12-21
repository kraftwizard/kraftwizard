# @kraftwizard/expressions — public API

Every export, by entry point, with its signature. Generated from the built
declarations by `npm run api:report -- --update`; CI fails when the exports
or their signatures differ from this file, so a change to the public API is
a reviewed change here. Each line is a semver commitment.

## `@kraftwizard/expressions`

36 exports.

| Export | Kind |
|---|---|
| `EvaluateOptions` | interface |
| `ExpressionContext` | interface |
| `ExpressionError` | class |
| `ExpressionEvaluateOptions` | interface |
| `ExpressionNode` | interface |
| `ExpressionValue` | type |
| `Pipe` | type |
| `PipeCall` | interface |
| `Pipeline` | interface |
| `PipelineOptions` | interface |
| `TemplateCheckOptions` | interface |
| `TemplateIssue` | interface |
| `TemplateIssueCode` | type |
| `TemplateOptions` | interface |
| `TemplatePart` | type |
| `addedFunctionNames` | const |
| `builtInFunctionNames` | const |
| `builtInFunctions` | const |
| `builtInPipes` | const |
| `collectDependencies` | function |
| `evaluateAst` | function |
| `evaluateExpression` | function |
| `evaluatePipeline` | function |
| `expressionGrammar` | const |
| `expressionIssues` | function |
| `expressionPaths` | function |
| `functionNames` | const |
| `parse` | function |
| `parseTemplate` | function |
| `renderTemplate` | function |
| `splitPipeline` | function |
| `templateIssues` | function |
| `templatePaths` | function |
| `templateValue` | function |
| `tryEvaluate` | function |
| `workflowFunctions` | const |

<details><summary>Signatures</summary>

```ts
EvaluateOptions: { maxSteps?: number | undefined; maxTimeMs?: number | undefined; scope?: Record<string, unknown> | undefined }
ExpressionContext: { extras?: Record<string, unknown> | undefined; pipes?: boolean | undefined; self?: unknown; values?: Record<string, unknown> | undefined }
ExpressionError: new (message: string) { cause?: unknown; message: string; name: string; stack?: string | undefined }
ExpressionEvaluateOptions: { maxSteps?: number | undefined; maxTimeMs?: number | undefined; scope?: Record<string, unknown> | undefined }
ExpressionNode: { type: string }
ExpressionValue: string | number | boolean | object | RegExp | null | undefined
Pipe: (value: unknown, ...args: unknown[]) => unknown
PipeCall: { args: string[]; name: string }
Pipeline: { expression: string; pipes: PipeCall[] }
PipelineOptions: { maxSteps?: number | undefined; maxTimeMs?: number | undefined; pipes?: Record<string, Pipe> | undefined; scope?: Record<string, unknown> | undefined }
TemplateCheckOptions: { functions?: Iterable<string> | undefined; pipes?: Iterable<string> | undefined }
TemplateIssue: { code: TemplateIssueCode; index: number; message: string }
TemplateIssueCode: 'template.unclosed' | 'template.empty' | 'template.syntax' | 'template.function' | 'template.pipe'
TemplateOptions: { maxRenderMs?: number | undefined; maxSteps?: number | undefined; maxTimeMs?: number | undefined; pipes?: Record<string, Pipe> | undefined; scope?: Record<string, unknown> | undefined; stringify?: ((value: unknown) => string) | undefined }
TemplatePart: { kind: 'text'; text: string; } | { kind: 'expression'; source: string; start: number; end: number; }
addedFunctionNames: readonly string[]
builtInFunctionNames: readonly string[]
builtInFunctions: Record<string, (...args: never[]) => unknown>
builtInPipes: Record<string, Pipe>
collectDependencies: (expression: string, options?: { pipes?: boolean; }) => string[]
evaluateAst: (node: Expression, options?: EvaluateOptions) => unknown
evaluateExpression: (expression: string, context?: ExpressionContext) => unknown
evaluatePipeline: (source: string, options?: PipelineOptions) => unknown
expressionGrammar: Readonly<{ nodes: readonly string[]; unaryOperators: readonly string[]; binaryOperators: readonly string[]; forbiddenNames: readonly string[]; limits: Readonly<{ depth: 256; steps: 10000; timeMs: 100; stringLength: 1000000; arrayLength: 100000; exponent: 1000; }>; }>
expressionIssues: (source: string, options?: TemplateCheckOptions, index?: number) => TemplateIssue[]
expressionPaths: (source: string) => string[]
functionNames: readonly string[]
parse: (expression: string) => Expression
parseTemplate: (text: string) => TemplatePart[]
renderTemplate: (text: string, options?: TemplateOptions) => string
splitPipeline: (source: string) => Pipeline
templateIssues: (text: string, options?: TemplateCheckOptions) => TemplateIssue[]
templatePaths: (text: string) => string[]
templateValue: (text: string, options?: TemplateOptions) => unknown
tryEvaluate: (expression: string, context?: ExpressionContext, fallback?: unknown) => { ok: true; value: unknown; } | { ok: false; error: string; value: unknown; }
workflowFunctions: Record<string, (...args: never[]) => unknown>
```

</details>

## `@kraftwizard/expressions/checks`

2 exports.

| Export | Kind |
|---|---|
| `ExpressionIssue` | interface |
| `schemaExpressionIssues` | function |

<details><summary>Signatures</summary>

```ts
ExpressionIssue: { code: 'expression-syntax' | 'expression-xor' | 'expression-function' | 'expression-arguments' | 'expression-name'; message: string; path: string; severity: 'error' | 'warning' }
schemaExpressionIssues: (schema: unknown) => ExpressionIssue[]
```

</details>
