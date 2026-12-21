# @kraftwizard/workflow-core API reference

The KraftWizard workflow format, runtime and built-in steps — run your users' workflows in your own backend

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/workflow-core`](#kraftwizardworkflow-core)
- [`@kraftwizard/workflow-core/runtime`](#kraftwizardworkflow-coreruntime)
- [`@kraftwizard/workflow-core/git`](#kraftwizardworkflow-coregit)
- [`@kraftwizard/workflow-core/ops`](#kraftwizardworkflow-coreops)
- [`@kraftwizard/workflow-core/mcp`](#kraftwizardworkflow-coremcp)
- [`@kraftwizard/workflow-core/partners`](#kraftwizardworkflow-corepartners)
- [`@kraftwizard/workflow-core/sandbox`](#kraftwizardworkflow-coresandbox)
- [`@kraftwizard/workflow-core/steps`](#kraftwizardworkflow-coresteps)
- [`@kraftwizard/workflow-core/postgres`](#kraftwizardworkflow-corepostgres)
- [`@kraftwizard/workflow-core/webhooks`](#kraftwizardworkflow-corewebhooks)
- [`@kraftwizard/workflow-core/testing`](#kraftwizardworkflow-coretesting)

## `@kraftwizard/workflow-core`

### Activation

*interface*

A workflow that is live for a tenant: the definition snapshot its trigger starts runs on.

```ts
interface Activation {
    tenantId: string;
    workflowId: string;
    definitionHash: string;
    version: number | null;
    activatedAt: string;
    event?: string;
}
```

### Actor

*interface*

Who did something, as the host knows them.

```ts
interface Actor {
    type: 'user' | 'api' | 'system';
    id: string;
    name?: string;
}
```

### addTime

*function*

`from` plus `amount` of `unit`. Working hours count only the calendar's
working hours on its working days, skipping holidays; a working day is
one day's working hours. Without a calendar, Monday to Friday, 09:00 to
17:00, in `timeZone`.

```ts
function addTime(from: Date, amount: number, unit: TimeUnit | string, calendar: BusinessCalendar | undefined, timeZone?: string): Date;
```

### ancestors

*function*

Every step that can run before `id`.

```ts
function ancestors(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex): Set<string>;
```

### AppEventType

*interface*

An app event the host emits: its type, such as
`deal.stageChanged`, and its payload's schema, which `emit()` checks and
the editor reads to type `{{<trigger>.payload.…}}`.

```ts
interface AppEventType {
    type: string;
    label: string;
    description?: string;
    payload: JsonSchema;
}
```

### ApprovalDelivery

*interface*

An approval to send to its approvers: each one's single-use token,
and approve and reject links when the host builds them (`approvalLink`).
Tokens reach this hook only — never an event, a log or storage, which
keeps only their hashes. `kind` says why: a new request, a reminder for
those who haven't decided, or an escalation.

```ts
interface ApprovalDelivery {
    kind: 'requested' | 'reminded' | 'escalated';
    tenantId: string;
    runId: string;
    workflowId: string;
    nodeId: string;
    waitId: string;
    message?: string;
    deadline?: string;
    form?: DecisionForm;
    to: Array<{
        approver: string;
        token: string;
        links?: {
            approve: string;
            reject: string;
        };
    }>;
}
```

### ApprovalVote

*interface*

One approver's decision on a request that needs several.

```ts
interface ApprovalVote {
    by: string;
    decision: 'approved' | 'rejected';
    at: string;
    comment?: string | null;
    values?: Record<string, unknown>;
}
```

### Attempt

*interface*

One attempt at a step: when it started and ended, and its error if it failed.

```ts
interface Attempt {
    startedAt: string;
    endedAt?: string;
    error?: {
        code: string;
        message: string;
        retryable: boolean;
        field?: string;
    };
}
```

### AuditAction

*type*

Every action an `AuditEvent` records.

```ts
type AuditAction = 'run.cancelled' | 'run.paused' | 'run.resumed' | 'run.retried' | 'run.replayed' | 'run.step_skipped' | 'run.migrated' | 'run.rerun' | 'approval.decided' | 'workflow.activated' | 'workflow.deactivated' | 'runs.deleted' | 'tenant.exported' | 'tenant.deleted' | 'credential.used';
```

### AuditEvent

*interface*

One thing a person or the host did to runs, workflows or a tenant's data
. A host builds its audit log from these; the runtime keeps none.

```ts
interface AuditEvent {
    schema: 'kw.audit/1';
    id: string;
    at: string;
    tenantId: string;
    actor: Actor;
    action: AuditAction;
    target: {
        type: 'run' | 'workflow' | 'tenant';
        id: string;
        workflowId?: string;
    };
    data?: Record<string, unknown>;
}
```

### AUTH_SCHEMES

*const*

The built-in authentication schemes.

```ts
const AUTH_SCHEMES: AuthScheme[];
```

### AuthScheme

*interface*

How a connection authenticates: the fields the editor shows, and
the `ConnectionAuth` kind the host's credentials adapter builds from them.
For API keys, bearer tokens and basic auth the fields are that
`ConnectionAuth`'s own keys; for OAuth 2 they configure the host's flow,
which ends in an `oauth2` access token the host refreshes.

```ts
interface AuthScheme {
    id: AuthSchemeId;
    label: string;
    kind: 'apiKey' | 'bearer' | 'basic' | 'oauth2';
    fields: SettingsField[];
}
```

### AuthSchemeId

*type*

An authentication scheme's ID.

```ts
type AuthSchemeId = 'apiKey' | 'bearer' | 'basic' | 'oauth2.authorizationCode' | 'oauth2.clientCredentials';
```

### Branch

*interface*

A parallel branch that isn't running right now, and why.

```ts
interface Branch {
    next: RunState['next'];
    loops: LoopFrame[];
    attempt: number;
    resume?: RunState['resume'];
    retrying?: boolean;
    waitId?: string;
    join?: string;
    notBefore?: number;
}
```

### BUILT_IN_CONNECTIONS

*const*

The built-in connection types, with Slack's test call.

```ts
const BUILT_IN_CONNECTIONS: ConnectionManifest[];
```

### BUILT_IN_STEP_TYPES

*const*

The built-in manifests, by type.

```ts
const BUILT_IN_STEP_TYPES: string[];
```

### BUILT_IN_STEPS

*const*

The manifests of the built-in steps.

```ts
const BUILT_IN_STEPS: StepManifest[];
```

### BusinessCalendar

*interface*

Working days and hours, and days off, for delays and timeouts in working time.

```ts
interface BusinessCalendar {
    timezone?: string;
    days?: number[];
    hours?: {
        start: string;
        end: string;
    };
    holidays?: string[];
}
```

### calendarProblems

*function*

What's wrong with a calendar, for `validate()`; empty when it's fine.

```ts
function calendarProblems(cal: unknown): string[];
```

### canonicalJson

*function*

JSON with object keys sorted, so equal content gives equal text.

```ts
function canonicalJson(value: unknown): string;
```

### CanvasColor

*type*

The colours a sticky note or a group can take.

```ts
type CanvasColor = 'yellow' | 'blue' | 'green' | 'pink' | 'gray';
```

### CanvasGroup

*interface*

A labelled frame around some steps; it follows them as they move.

```ts
interface CanvasGroup {
    id: string;
    label: string;
    nodes: string[];
    color?: CanvasColor;
}
```

### CanvasLayout

*interface*

The canvas's own additions to a definition.

```ts
interface CanvasLayout {
    notes?: CanvasNote[];
    groups?: CanvasGroup[];
}
```

### CanvasNote

*interface*

Free text on the canvas. Plain text: never HTML.

```ts
interface CanvasNote {
    id: string;
    text: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
    color?: CanvasColor;
}
```

### checkDecisionValues

*function*

Checks submitted values against a decision form: required fields, types,
options and limits. Returns the values to keep — declared fields only,
numbers as numbers — and any issues.

```ts
function checkDecisionValues(form: DecisionForm, input: unknown): {
    values: Record<string, unknown>;
    issues: DecisionIssue[];
};
```

### checkTestCase

*function*

Checks a finished run against a saved test's expectations.

```ts
function checkTestCase(tc: TestCase, run: {
    id?: string;
    status: string;
    steps: Record<string, {
        status: string;
        output?: unknown;
    }>;
}): TestCaseResult;
```

### Clock

*interface*

The time source the runtime and adapters read, so tests can control it.

```ts
interface Clock {
    now(): number;
}
```

### CODE_STEP

*const*

Run code: a short JavaScript function the workflow's author writes,
run by the `./sandbox` entry in a separate process, inside a WebAssembly
interpreter with no network, files, timers or host objects. Not a built-in:
a host that runs the sandbox registers it (`createStepRegistry([CODE_STEP])`),
and a definition with it requires the `customCode` feature. Its own module,
so neither the editor nor the sandbox loads the built-in manifests for it.

```ts
const CODE_STEP: StepManifest;
```

### compare

*function*

Whether one comparison holds, given both sides' values.

```ts
function compare(op: OperatorId, left: unknown, right: unknown): boolean;
```

### Condition

*interface*

One row of an If / else or Filter: a left value, a comparison and a right value.

```ts
interface Condition {
    left: string;
    op: OperatorId;
    right?: string;
}
```

### Connection

*interface*

An app connection the host resolves for a step: its type,
credentials and any other data the step needs.

```ts
interface Connection {
    id: string;
    type: string;
    auth: ConnectionAuth;
    data?: Record<string, unknown>;
    status?: 'ok' | 'needs_reauth';
}
```

### ConnectionAuth

*type*

A connection's credentials: a bearer token, an API key, basic auth or an OAuth 2 access token.

```ts
type ConnectionAuth = {
    kind: 'bearer';
    token: string;
} | {
    kind: 'apiKey';
    in: 'header' | 'query';
    name: string;
    value: string;
} | {
    kind: 'basic';
    username: string;
    password: string;
} | {
    kind: 'oauth2';
    accessToken: string;
    expiresAt?: string;
};
```

### ConnectionManifest

*interface*

A kind of connection: the schemes it accepts, and a call that checks it works.

```ts
interface ConnectionManifest {
    type: ConnectionType;
    label: string;
    auth: AuthSchemeId[];
    test?: {
        method?: 'GET' | 'POST';
        url: string;
        failWhen?: string;
    };
}
```

### ConnectionType

*type*

What a connection is for: a built-in kind, or a host's own (e.g. `orbit`). The host resolves the actual credentials.

```ts
type ConnectionType = 'slack' | 'http' | 'ai' | 'partner' | 'mcp' | (string & {});
```

### ConnectionUse

*interface*

A step setting that holds a connection ID, and the kind of connection it picks.

```ts
interface ConnectionUse {
    nodeId: string;
    field: string;
    connectionId: string;
    type?: string;
}
```

### connectionUses

*function*

Every connection a definition's steps use, step by step, in the order of the steps.

```ts
function connectionUses(definition: Pick<WorkflowDefinition, 'nodes'>, registry?: StepRegistry): ConnectionUse[];
```

### CORE_HANDLERS

*const*

Handlers for the built-in steps that run inside the runtime: logic, waits,
approvals, end and data steps. A runtime always has them unless the host
replaces one by type.

```ts
const CORE_HANDLERS: Record<string, StepHandler>;
```

### CreatedRun

*interface*

A run being created, as a storage adapter's `onCreateRun` sees it: the
record, `hostRef` included, and its first events (`run.queued` first).

```ts
interface CreatedRun {
    run: RunRecord;
    events: readonly RunEvent[];
}
```

### createEmailHandler

*function*

Starts runs from inbound mail. The host's mail service calls the
returned function once per message. Errors from starting the run —
a refused quota, a message over the payload cap, an invalid definition —
are thrown, so the mail service can retry or bounce it.

```ts
function createEmailHandler(o: EmailHandlerOptions): (mail: InboundEmail) => Promise<EmailResult>;
```

### CreateRunHook

*type*

A host's own write in the step that creates a run, such as counting it
against a plan: called once for each run created, not for a repeated
delivery that finds an earlier one. It commits or fails with the run: when
it throws, no run is created and `createRun` rejects with its error. `tx` is
the adapter's transaction, where it has one.

```ts
type CreateRunHook<Tx = undefined> = (created: CreatedRun, tx: Tx) => void | Promise<void>;
```

### createRuntime

*function*

Creates a workflow runtime over the host's storage and queue: it starts,
runs, waits, retries and inspects runs. Steps run when the host
calls `work()` or `drain()`.

```ts
function createRuntime(options: RuntimeOptions): {
    start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>;
    startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{
        run: RunRecord;
        created: boolean;
    }>;
    test: (definition: unknown, input: unknown, o: Omit<StartOptions, "mode"> & {
        onEvent?: EventListener;
    }) => Promise<RunRecord>;
    continueTest: (tenantId: string, runId: string, o?: {
        stop?: boolean;
        onEvent?: EventListener;
    }) => Promise<RunRecord>;
    runTestCases: (definition: unknown, o: {
        tenantId: string;
        testMode?: TestMode;
        cases?: TestCase[];
    }) => Promise<TestCaseResult[]>;
    inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{
        nodeId: string;
        change: "removed" | "changed";
        runs: number;
        versions: Array<number | null>;
    }>>;
    get: (tenantId: string, runId: string) => Promise<RunRecord | null>;
    list: (tenantId: string, filter?: RunFilter, page?: {
        cursor?: string;
        limit?: number;
    }) => Promise<Page<RunRecord>>;
    events: (tenantId: string, runId: string) => Promise<RunEvent[]>;
    cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    resumeHeld: (tenantId: string, o?: {
        workflowId?: string;
        by?: string | Actor;
    }) => Promise<number>;
    retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    rerun: (tenantId: string, runId: string, o?: {
        definition?: unknown;
        by?: string | Actor;
    }) => Promise<RunRecord>;
    migrateRuns: (tenantId: string, o: {
        workflowId: string;
        to: unknown;
        mapping?: Record<string, string>;
        runIds?: readonly string[];
        by?: string | Actor;
    }) => Promise<{
        migrated: string[];
        skipped: Array<{
            runId: string;
            reason: string;
        }>;
    }>;
    resumeWait: (token: string, payload?: {
        decision?: "approved" | "rejected";
        by?: string;
        comment?: string;
        values?: Record<string, unknown>;
        [key: string]: unknown;
    }) => Promise<RunRecord>;
    decide: (tenantId: string, runId: string, decision: "approved" | "rejected", byOrOptions?: string | Actor | {
        by?: string | Actor;
        comment?: string;
        values?: Record<string, unknown>;
        nodeId?: string;
        override?: boolean;
    }, commentArg?: string) => Promise<RunRecord>;
    skip: (tenantId: string, runId: string, o: {
        output: unknown;
        port?: string;
        by?: string | Actor;
    }) => Promise<RunRecord>;
    exportRun: (tenantId: string, runId: string, o?: {
        sensitive?: readonly string[];
    }) => Promise<RunExport>;
    emit: (type: string, payload: Record<string, unknown>, o: {
        tenantId: string;
        idempotencyKey?: string;
    }) => Promise<{
        started: RunRecord[];
        resumed: string[];
    }>;
    activate: (input: unknown, o: {
        tenantId: string;
        missed?: "once" | "all" | "skip";
        by?: string | Actor;
    }) => Promise<Activation>;
    deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>;
    runSchedules: (o?: {
        batch?: number;
        concurrency?: number;
        maxBatches?: number;
    }) => Promise<number>;
    sweep: (o?: {
        quietMs?: number;
        limit?: number;
    }) => Promise<number>;
    prune: (o?: {
        batch?: number;
        maxBatches?: number;
    }) => Promise<{
        counters: number;
        claims: number;
        blobs: number;
    }>;
    pruneRuns: (o: {
        olderThan: number | string | Date | ((tenantId: string) => number | null | undefined);
        tenantId?: string | readonly string[];
        batch?: number;
        by?: string | Actor;
    }) => Promise<number>;
    observe: (o?: {
        limit?: number;
    }) => Promise<void>;
    drain: (o?: {
        maxJobs?: number;
        schedules?: boolean;
        pool?: string;
    }) => Promise<number>;
    work: (o?: {
        concurrency?: number;
        pollMs?: number;
        leaseMs?: number;
        scheduleEveryMs?: number;
        sweepEveryMs?: number;
        metricsEveryMs?: number;
        pruneEveryMs?: number;
        pool?: string;
    }) => {
        stop(so?: {
            deadlineMs?: number;
        }): Promise<void>;
        readonly inflight: number;
    };
    usage: (tenantId: string, o?: {
        from?: string;
        to?: string;
    }) => Promise<{
        production: number;
        test: number;
        replays: number;
    }>;
    health: () => Promise<{
        ok: boolean;
        queue: {
            due: number;
            delayed: number;
            leased: number;
            oldestDueMs: number | null;
            expiredLeases: number;
        };
        warnings: {
            code: "sweep.stale" | "sweep.unsupported";
            message: string;
        }[];
    }>;
    liveness: () => {
        ok: boolean;
        workers: number;
        stalledMs: number;
    };
    readiness: (o?: {
        timeoutMs?: number;
    }) => Promise<{
        ok: boolean;
        checks: Record<"storage" | "queue", {
            ok: boolean;
            ms: number;
            error?: string;
        }>;
    }>;
    inbound: (r: InboundRequest) => Promise<void>;
    webhooks: (o?: Omit<WebhookHandlerOptions, "runtime" | "storage">) => (req: WebhookRequest) => Promise<WebhookResponse>;
    deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>;
    eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>;
    exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>;
    deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>;
    on: (type: RunEventType | "*", fn: EventListener) => () => void;
    registry: StepRegistry;
};
```

### createStepRegistry

*function*

A registry holding the built-in steps.

```ts
function createStepRegistry(extra?: Iterable<StepManifest>): StepRegistry;
```

### createWebhookHandler

*function*

Secrets are read from the credentials adapter as `webhook:<workflowId>`
and, during rotation, `webhook:<workflowId>:previous`.

```ts
function createWebhookHandler(o: WebhookHandlerOptions): (req: WebhookRequest) => Promise<WebhookResponse>;
```

### CredentialsAdapter

*interface*

Credentials: the host resolves secrets and connections when a step runs.

```ts
interface CredentialsAdapter {
    secret(tenantId: string, name: string): Promise<string | undefined>;
    connection(tenantId: string, connectionId: string): Promise<Connection | undefined>;
    refresh?(tenantId: string, connectionId: string): Promise<Connection>;
    needsReauth?(tenantId: string, connectionId: string, reason: string): Promise<void>;
}
```

### CronParse

*type*

What `parseCron` returns: the parsed schedule, or an error saying which part is wrong.

```ts
type CronParse = {
    ok: true;
    schedule: CronSchedule;
} | {
    ok: false;
    error: string;
};
```

### CronSchedule

*interface*

A parsed cron expression: the minutes, hours, days, months and weekdays it matches.

```ts
interface CronSchedule {
    minute: Set<number>;
    hour: Set<number>;
    dayOfMonth: Set<number>;
    month: Set<number>;
    weekday: Set<number>;
    anyDayOfMonth: boolean;
    anyWeekday: boolean;
}
```

### DECISION_FIELD_TYPES

*const*

The field types a decision form may use.

```ts
const DECISION_FIELD_TYPES: readonly [
    "text",
    "textarea",
    "email",
    "number",
    "select",
    "radio",
    "checkbox",
    "date"
];
```

### DecisionField

*interface*

One question on a decision form, in the forms package's field shape.

```ts
interface DecisionField {
    id?: string;
    name: string;
    type: DecisionFieldType;
    props?: {
        label?: string;
        required?: boolean;
        options?: Array<string | {
            label: string;
            value: string;
        }>;
        min?: number;
        max?: number;
        maxLength?: number;
        helperText?: string;
    };
}
```

### DecisionFieldType

*type*

A field type a decision form may use.

```ts
type DecisionFieldType = (typeof DECISION_FIELD_TYPES)[number];
```

### DecisionForm

*interface*

A decision form: a form schema with the fields the approver fills in.

```ts
interface DecisionForm {
    id?: string;
    version?: string;
    fields: DecisionField[];
}
```

### decisionFormProblems

*function*

Why a decision form isn't usable, or [] (for validate()).

```ts
function decisionFormProblems(form: unknown): string[];
```

### DecisionIssue

*interface*

An answer that doesn't fit its field.

```ts
interface DecisionIssue {
    field: string;
    message: string;
}
```

### DecisionValuesError

*class*

A decision's answers don't fit the approval's decision form.

```ts
class DecisionValuesError extends Error {
    readonly issues: Array<{
        field: string;
        message: string;
    }>;
    readonly code = "approval.values";
    constructor(issues: Array<{
        field: string;
        message: string;
    }>);
}
```

### DEFAULT_LIMITS

*const*

The limits a runtime uses where the host doesn't set its own.

```ts
const DEFAULT_LIMITS: Readonly<Limits>;
```

### DefinitionDiff

*interface*

Everything that differs between two definitions.

```ts
interface DefinitionDiff {
    added: string[];
    removed: string[];
    changed: Array<{
        id: string;
        changes: ValueChange[];
    }>;
    moved: string[];
    edges: {
        added: WorkflowEdge[];
        removed: WorkflowEdge[];
    };
    workflow: ValueChange[];
    same: boolean;
}
```

### definitionHash

*function*

The ID of a definition's exact content: `sha256:` and 16 hex digits.

```ts
function definitionHash(definition: unknown): string;
```

### DequeueOptions

*interface*

How many jobs to lease, for how long, and the per-tenant cap.

```ts
interface DequeueOptions {
    limit: number;
    leaseMs: number;
    tenantCap?: (tenantId: string) => number;
    tenants?: {
        only?: readonly string[];
        except?: readonly string[];
    };
}
```

### descendants

*function*

Every step reachable from `id`, not including it (unless there is a cycle).

```ts
function descendants(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex): Set<string>;
```

### describeCron

*function*

A schedule in plain English, e.g. “Every weekday at 09:00”.

```ts
function describeCron(expression: string): string;
```

### diffDefinitions

*function*

What changed from `a` to `b`.

```ts
function diffDefinitions(a: WorkflowDefinition, b: WorkflowDefinition): DefinitionDiff;
```

### EmailHandlerOptions

*interface*

Options for `createEmailHandler`: the runtime that starts runs and the storage that holds activations.

```ts
interface EmailHandlerOptions {
    runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'> & Partial<Pick<ReturnType<typeof createRuntime>, 'inbound'>>;
    storage: StorageAdapter;
    now?: () => number;
}
```

### EmailResult

*type*

What became of a message: a run started, the run an earlier delivery of it
started, or nothing — no active workflow starts on email here, the mail
wasn't sent to the trigger's address, or its subject didn't match.

```ts
type EmailResult = {
    status: 'started' | 'duplicate';
    runId: string;
} | {
    status: 'ignored';
    reason: 'workflow' | 'address' | 'subject';
};
```

### ErrorPath

*interface*

Another workflow, started with the failed run's details as its input.

```ts
interface ErrorPath {
    workflowId: string;
}
```

### evaluateConditions

*function*

Whether the rows hold, joined by all or any. A row with an empty left side is ignored.

```ts
function evaluateConditions(conditions: Condition[], logic: 'all' | 'any', valueOf: (template: string) => unknown): boolean;
```

### EventListener

*type*

Receives run events from `runtime.on()` as they happen.

```ts
type EventListener = (event: RunEvent) => void;
```

### FatalError

*class*

Retrying can't help: bad input, a missing record, a refused request.

```ts
class FatalError extends StepError {
    constructor(message: string, options?: {
        code?: string;
        field?: string;
    });
}
```

### Feature

*type*

A feature's name, as `requires` lists it.

```ts
type Feature = keyof typeof FEATURES;
```

### FEATURES

*const*

Every feature this runtime supports, with its label; its comment says what it adds.

```ts
const FEATURES: {
    readonly errorOutputs: "Error outputs";
    readonly approvalForms: "Approval forms";
    readonly approvalRules: "Approval rules";
    readonly businessCalendars: "Business calendars";
    readonly parallelBranches: "Parallel branches";
    readonly flowControl: "Flow control";
    readonly respondToCaller: "Respond to the caller";
    readonly subworkflows: "Sub-workflows";
    readonly whileLoops: "Repeat loops";
    readonly mcpTools: "MCP tools";
    readonly startForms: "Start forms";
    readonly switchConditions: "Switch conditions";
    readonly httpErrorChecks: "HTTP error checks";
    readonly customCode: "Custom code";
};
```

### featuresUsed

*function*

The post-v1 features a definition uses, sorted. Tolerates any shape.

```ts
function featuresUsed(def: Partial<WorkflowDefinition> | Record<string, unknown>): Feature[];
```

### FINAL_STATUSES

*const*

The statuses a run ends in.

```ts
const FINAL_STATUSES: readonly RunStatus[];
```

### FlowControl

*interface*

A workflow's flow control, in `settings.flow`.

```ts
interface FlowControl {
    priority?: 'low' | 'normal' | 'high';
    throttle?: {
        limit: number;
        seconds: number;
        key?: string;
    };
    debounce?: {
        seconds: number;
        key?: string;
    };
    batch?: {
        size: number;
        seconds: number;
        key?: string;
    };
    steps?: Array<{
        connection?: string;
        provider?: string;
        limit: number;
        seconds: number;
    }>;
}
```

### flowProblems

*function*

What's wrong with a workflow's flow control, as `[path, message]` pairs under `/settings/flow`; empty when it's fine.

```ts
function flowProblems(flow: unknown): Array<[
    string,
    string
]>;
```

### FormatVersionError

*class*

A definition written for a newer format than this package knows.

```ts
class FormatVersionError extends Error {
    readonly found: number;
    readonly code = "format.version";
    constructor(found: number);
}
```

### GraphIndex

*interface*

A definition's nodes by ID, with the edges leaving and arriving at each, from `indexGraph`.

```ts
interface GraphIndex {
    byId: Map<string, WorkflowNode>;
    out: Map<string, WorkflowEdge[]>;
    in: Map<string, WorkflowEdge[]>;
}
```

### HASH_PREFIX

*const*

The prefix of a value hashed under "don't store", so a stored hash is recognisable.

```ts
const HASH_PREFIX = "sha256:";
```

### hashValue

*const*

The stored form of a "don't store" value: `sha256:` and the SHA-256 of its canonical JSON.

```ts
const hashValue: (value: unknown) => string;
```

### InboundEmail

*interface*

One inbound message, parsed by the host's mail service: the tenant and
workflow it is routed to, and the mail itself. Attachments are stored by
the host and passed by reference, never as bytes.

```ts
interface InboundEmail {
    tenantId: string;
    workflowId: string;
    messageId?: string;
    from: string;
    to: string[];
    subject?: string;
    text?: string;
    html?: string;
    attachments?: Array<{
        name: string;
        size: number;
        contentType: string;
        ref?: string;
    }>;
    receivedAt?: string;
}
```

### InboundKind

*type*

What arrived: a webhook delivery that passed verification, one that didn't
(`webhook.unverified`: a bad or missing signature or token, or a
request no active workflow listens for, counted apart so a flood of them
can't use up the tenant's `webhook` limit), a resume token or decision, an
app event, or a start.

```ts
type InboundKind = 'webhook' | 'webhook.unverified' | 'resume' | 'event' | 'start';
```

### InboundLimit

*type*

The host's limit: allows or refuses a request from outside.

```ts
type InboundLimit = (r: InboundRequest) => InboundVerdict | Promise<InboundVerdict>;
```

### InboundRequest

*interface*

One request from outside, as the limit sees it.

```ts
interface InboundRequest {
    tenantId: string;
    kind: InboundKind;
    workflowId?: string;
}
```

### InboundVerdict

*type*

Allowed, or refused with how long to wait.

```ts
type InboundVerdict = boolean | {
    allowed: boolean;
    retryAfterSeconds?: number;
};
```

### indexGraph

*function*

Indexes a definition's nodes and edges. The first node with an ID wins, and
edges to or from unknown nodes are left out.

```ts
function indexGraph(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>): GraphIndex;
```

### InputError

*class*

What a run was started or an event emitted with doesn't fit what it
declares: a manual start's input form, or a registered event's
payload schema. Nothing starts.

```ts
class InputError extends Error {
    readonly issues: Array<{
        field: string;
        message: string;
    }>;
    readonly code = "input.invalid";
    constructor(issues: Array<{
        field: string;
        message: string;
    }>);
}
```

### InvalidDefinitionError

*class*

A definition the runtime refuses to start: it has validation errors.

```ts
class InvalidDefinitionError extends Error {
    readonly issues: Array<{
        code: string;
        message: string;
        nodeId?: string;
    }>;
    readonly code = "definition.invalid";
    constructor(issues: Array<{
        code: string;
        message: string;
        nodeId?: string;
    }>);
}
```

### isFeature

*const*

Whether this runtime knows a feature name.

```ts
const isFeature: (name: string) => name is Feature;
```

### isLoopType

*const*

Whether a step type repeats a body: For each or Repeat while.

```ts
const isLoopType: (type: string | undefined) => boolean;
```

### isOperator

*const*

Whether a value is the ID of a known comparison.

```ts
const isOperator: (id: unknown) => id is OperatorId;
```

### IssueCode

*type*

Every code `validate` reports, so hosts can translate them.

```ts
type IssueCode = 'format.shape' | 'format.version' | 'trigger.none' | 'trigger.many' | 'step.unknown' | 'step.version' | 'step.notAllowed' | 'id.invalid' | 'id.duplicate' | 'id.reserved' | 'id.shadowsFunction' | 'edge.duplicate' | 'edge.dangling' | 'edge.port' | 'edge.toTrigger' | 'edge.self' | 'edge.fromEnd' | 'edge.fanout' | 'parallel.loop' | 'parallel.join' | 'graph.cycle' | 'graph.unreachable' | 'feature.unsupported' | 'approval.form' | 'trigger.form' | 'approval.rule' | 'calendar.invalid' | 'respond.step' | 'flow.invalid' | 'layout.invalid' | 'tests.invalid' | 'field.required' | 'field.type' | 'field.option' | 'field.cron' | 'field.range' | 'template.unclosed' | 'template.empty' | 'template.syntax' | 'template.function' | 'template.pipe' | 'secret.use' | 'ref.unknown' | 'ref.order' | 'ref.loop' | 'branch.none' | 'branch.open' | 'loop.body' | 'loop.nested';
```

### IssueLevel

*type*

How serious a validation issue is. Errors stop a run; warnings don't.

```ts
type IssueLevel = 'error' | 'warning';
```

### isTimeZone

*function*

Whether `timeZone` is an IANA zone this platform knows.

```ts
function isTimeZone(timeZone: string): boolean;
```

### isWorkingUnit

*const*

Whether a unit counts working time.

```ts
const isWorkingUnit: (unit: unknown) => unit is "workingHours" | "workingDays";
```

### Job

*interface*

A queued job. It carries only IDs; the run's state is in storage.

```ts
interface Job {
    id: string;
    kind: JobKind;
    tenantId: string;
    runId: string;
    waitId?: string;
    workflowKey?: string;
    workflowCap?: number;
    priority?: number;
}
```

### JobKind

*type*

What a queued job does: `advance` runs the next step, `wake` ends a timed
wait, `deadline` ends a wait whose deadline passed, and `remind` and
`escalate` nudge an approval that is still open.

```ts
type JobKind = 'advance' | 'wake' | 'deadline' | 'remind' | 'escalate';
```

### JsonSchema

*type*

A JSON Schema, as plain data.

```ts
type JsonSchema = {
    type?: string | string[];
    description?: string;
    properties?: Record<string, JsonSchema>;
    required?: string[];
    items?: JsonSchema;
    enum?: unknown[];
    additionalProperties?: boolean | JsonSchema;
    format?: string;
    [key: string]: unknown;
};
```

### LeasedJob

*interface*

A job a worker has leased from the queue, with the lease to ack, release or extend it.

```ts
interface LeasedJob extends Job {
    lease: string;
    deliveries: number;
}
```

### LimitError

*class*

A runtime limit was reached.

```ts
class LimitError extends StepError {
    constructor(message: string, code: `limit.${string}`);
}
```

### Limits

*interface*

Runtime limits (section 10.9's starting defaults, Q10).
Each can be changed per runtime and per tenant; each breach has a typed
error code and an event.

```ts
interface Limits {
    payloadBytes: number;
    inlineOutputBytes: number;
    outputBytes: number;
    stepsPerRun: number;
    countLoopIterations: boolean;
    loopStepsPerRun: number;
    loopItems: number;
    activeSeconds: number;
    totalSeconds: number;
    waitSeconds: number;
    httpTimeoutSeconds: number;
    httpMaxTimeoutSeconds: number;
    httpResponseBytes: number;
    webhookToleranceSeconds: number;
    retries: number;
    stepTimeoutSeconds: number;
    subworkflowDepth: number;
    stateBytes: number;
    definitionBytes: number;
    renderMs: number;
}
```

### Logger

*interface*

The host's logger. A step's log calls reach it with the run's secrets redacted.

```ts
interface Logger {
    debug(message: string, fields?: Record<string, unknown>): void;
    info(message: string, fields?: Record<string, unknown>): void;
    warn(message: string, fields?: Record<string, unknown>): void;
    error(message: string, fields?: Record<string, unknown>): void;
}
```

### LOOP_TYPES

*const*

The step types that repeat a body: For each and Repeat while.

```ts
const LOOP_TYPES: readonly string[];
```

### loopBody

*function*

The steps a loop runs once per item or pass: everything
reachable from its `each` output that its Done output doesn't also reach.

```ts
function loopBody(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, loopId: string, index?: GraphIndex): Set<string>;
```

### LoopFrame

*interface*

A loop in progress: its items (none for a Repeat), the current index and each pass's result so far.

```ts
interface LoopFrame {
    loopId: string;
    items: unknown[];
    index: number;
    entry: string;
    results: Array<{
        index: number;
        status: 'succeeded' | 'failed';
        output?: unknown;
    }>;
    failed: number;
}
```

### loopOf

*function*

The loop (For each or Repeat while) whose body holds `id`, if any.

```ts
function loopOf(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex): string | null;
```

### MASKED

*const*

What a masked value becomes in an export.

```ts
const MASKED = "[masked]";
```

### matchesFilter

*function*

Whether a run matches a filter. Shared with other adapters' tests.

```ts
function matchesFilter(run: RunRecord, f: RunFilter): boolean;
```

### memoryInboundLimiter

*function*

Fixed one-minute windows counted in this process's memory. For one instance, or tests.

```ts
function memoryInboundLimiter(o: {
    perMinute: PerMinute;
    now?: () => number;
}): InboundLimit;
```

### MemoryQueue

*class*

A fair in-process queue. Each tenant's jobs get increasing ranks from the
point the tenant joined, so a tenant with 100,000 jobs queued and one with
10 take turns rather than the small one waiting behind the backlog.

```ts
class MemoryQueue implements QueueAdapter {
    private readonly clock;
    private jobs;
    private nextRank;
    private floor;
    private seq;
    constructor(clock?: Clock);
    readonly tenantFilter = true;
    deleteTenant(tenantId: string): Promise<number>;
    enqueue(job: Omit<Job, 'id'> & {
        id?: string;
    }, runAt?: number): Promise<void>;
    add(job: Omit<Job, 'id'> & {
        id?: string;
    }, runAt?: number): void;
    dequeue(o: DequeueOptions): Promise<LeasedJob[]>;
    ack(job: LeasedJob): Promise<void>;
    ackNow(job: LeasedJob): void;
    tenantLag(limit: number): Promise<Array<{
        tenantId: string;
        due: number;
        oldestDueMs: number;
    }>>;
    jobsFor(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>>;
    release(job: LeasedJob, runAt?: number): Promise<void>;
    extend(job: LeasedJob, leaseMs: number): Promise<boolean>;
    stats(): Promise<{
        due: number;
        delayed: number;
        leased: number;
        oldestDueMs: number | null;
        expiredLeases: number;
    }>;
    nextDueAt(): number | null;
    get size(): number;
}
```

### MemoryStorage

*class*

An in-memory `StorageAdapter`, for tests, examples and single-process
prototypes. Everything is lost when the process exits.

```ts
class MemoryStorage implements StorageAdapter {
    private readonly clock;
    private definitions;
    private runs;
    private events;
    private blobs;
    private activations;
    private schedules;
    private claims;
    private order;
    constructor(clock?: Clock, options?: {
        outbox?: MemoryQueue;
        onCreateRun?: CreateRunHook;
    });
    private readonly onCreateRun?;
    readonly outbox?: MemoryQueue;
    private key;
    private write;
    putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void>;
    getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null>;
    createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{
        run: RunRecord;
        created: boolean;
    }>;
    getRun(tenantId: string, runId: string): Promise<StoredRun | null>;
    saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean>;
    prune(o: {
        now: string;
        limit: number;
    }): Promise<{
        counters: number;
        claims: number;
        blobs: number;
    }>;
    pruneRuns(o: {
        before: string;
        tenantId?: string;
        limit: number;
    }): Promise<Record<string, number>>;
    openRuns(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>;
    stuckRuns(o: {
        quietBefore: string;
        limit: number;
    }): Promise<Array<{
        tenantId: string;
        runId: string;
    }>>;
    listRuns(tenantId: string, filter: RunFilter, page: {
        cursor?: string;
        limit: number;
    }): Promise<Page<RunRecord>>;
    countRuns(tenantId: string, filter: RunFilter): Promise<number>;
    listEvents(tenantId: string, runId: string): Promise<RunEvent[]>;
    readonly multipleWaits = true;
    findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{
        runId: string;
        wait: WaitRecord;
    }>>;
    findTokenWait(tokenHash: string): Promise<{
        tenantId: string;
        runId: string;
    } | null>;
    deleteRuns(tenantId: string, filter: RunFilter): Promise<number>;
    exportTenant(tenantId: string): Promise<TenantData>;
    deleteTenant(tenantId: string): Promise<void>;
    putBlob(tenantId: string, runId: string, data: string): Promise<string>;
    getBlob(tenantId: string, ref: string): Promise<string | null>;
    deleteBlob(tenantId: string, ref: string): Promise<void>;
    setActivation(a: Activation | {
        tenantId: string;
        workflowId: string;
        definitionHash: null;
    }): Promise<void>;
    getActivation(tenantId: string, workflowId: string): Promise<Activation | null>;
    findEventListeners(tenantId: string, eventType: string): Promise<Activation[]>;
    putSchedule(s: ScheduleRecord): Promise<void>;
    deleteSchedule(tenantId: string, workflowId: string): Promise<void>;
    dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]>;
    advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean>;
    private claimed;
    claimSchedules(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]>;
    claimOnce(key: string, ttlMs: number): Promise<boolean>;
    releaseClaim(key: string): Promise<void>;
    private counters;
    bump(key: string, by: number, ttlMs: number): Promise<number>;
}
```

### Metrics

*interface*

Metrics hooks.

```ts
interface Metrics {
    counter(name: string, value: number, attributes?: Record<string, string>): void;
    histogram(name: string, value: number, attributes?: Record<string, string>): void;
    gauge?(name: string, value: number, attributes?: Record<string, string>): void;
}
```

### migrate

*function*

Bring a definition up to `SCHEMA_VERSION`.

```ts
function migrate(input: unknown, registry?: StepRegistry): MigrateResult;
```

**Parameters:**

- `registry` — step manifests, for step-level migrations and ports. Defaults to the built-ins.

**Throws:** {FormatVersionError} for a definition newer than this package.

### MigrateResult

*interface*

What `migrate` returns: the migrated definition and what changed.

```ts
interface MigrateResult {
    definition: WorkflowDefinition;
    changes: string[];
    fromVersion: number;
}
```

### nextRuns

*function*

The next `count` run times strictly after `from`.

```ts
function nextRuns(expression: string, timeZone?: string, count?: number, from?: Date): Date[];
```

### NodeOptions

*interface*

A step's failure handling: retries, backoff, timeout and whether the run stops or continues.

```ts
interface NodeOptions {
    retries?: number;
    backoff?: 'exponential' | 'fixed';
    timeout?: number;
    onError?: 'stop' | 'continue';
    notes?: string;
}
```

### Operator

*interface*

A comparison as the editor lists it: its ID, label and, where there is one, its expression symbol.

```ts
interface Operator {
    id: OperatorId;
    label: string;
    symbol?: string;
    unary?: boolean;
}
```

### OperatorId

*type*

The comparisons a condition row can use.

```ts
type OperatorId = 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'empty' | 'notEmpty';
```

### OPERATORS

*const*

Every comparison, in the order the editor lists them.

```ts
const OPERATORS: Operator[];
```

### OutboxJob

*interface*

A job to queue with a save: what `enqueue` takes, and when it is due (ms since the epoch; now when absent).

```ts
interface OutboxJob {
    job: Omit<Job, 'id'> & {
        id?: string;
    };
    runAt?: number;
}
```

### OutboxWrite

*interface*

What a save with an outbox writes to the queue in its own transaction.

```ts
interface OutboxWrite {
    enqueue: OutboxJob[];
    ack?: LeasedJob;
}
```

### outputOf

*function*

A step's output for its settings, for downstream autocomplete:
the manifest's `outputFor`, a built-in's own, an App event trigger's with
the payload its event registered, or else the manifest's `output`.

```ts
function outputOf(registry: StepRegistry, type: string, settings?: Record<string, unknown>): JsonSchema | undefined;
```

### OutputSchemaError

*class*

An output entered by hand doesn't fit the step's output schema.

```ts
class OutputSchemaError extends Error {
    readonly issues: string[];
    readonly code = "output.invalid";
    constructor(issues: string[]);
}
```

### Page

*interface*

One page of a list, with the cursor for the next page when there is one.

```ts
interface Page<T> {
    items: T[];
    cursor?: string;
}
```

### parseCron

*function*

Parses a five-field cron expression. Never throws: a bad expression comes
back as `{ ok: false, error }`.

```ts
function parseCron(expression: string): CronParse;
```

### parseWhen

*function*

`2026-11-02 09:30` (in the workflow's time zone) or any ISO 8601 time.

```ts
function parseWhen(text: string, timeZone: string): Date | null;
```

### PerMinute

*type*

Requests a minute for a tenant and kind; Infinity (or 0) means no limit.

```ts
type PerMinute = number | ((r: InboundRequest) => number);
```

### portOf

*const*

The port an edge leaves from: its `port`, or `out`.

```ts
const portOf: (edge: WorkflowEdge) => string;
```

### portsOf

*function*

The ports of a step, given its settings.

```ts
function portsOf(manifest: StepManifest, settings?: Record<string, unknown>): StepPort[];
```

### PRIORITY_PLACES

*const*

How many places in the fair line a high- or low-priority job moves.

```ts
const PRIORITY_PLACES = 64;
```

### promote

*function*

A copy of a definition for another environment: every step's
`connection` setting mapped through `connections` (source ID → target ID),
and any other exact setting values through `values`. Nothing else changes —
the version, the steps and their IDs stay — so the copy is the same
workflow, promoted. A connection with no mapping is listed in `missing`.

```ts
function promote(input: WorkflowDefinition, o?: {
    connections?: Record<string, string>;
    values?: Record<string, string>;
}): Promotion;
```

### Promotion

*interface*

What `promote` returns: the copy for the target environment, what it changed, and connections it couldn't map.

```ts
interface Promotion {
    definition: WorkflowDefinition;
    changes: string[];
    missing: string[];
}
```

### QueueAdapter

*interface*

Queue and scheduler. Jobs carry no payload beyond IDs;
the run's state is in storage. Order is fair across tenants.

```ts
interface QueueAdapter {
    enqueue(job: Omit<Job, 'id'> & {
        id?: string;
    }, runAt?: number): Promise<void>;
    dequeue(options: DequeueOptions): Promise<LeasedJob[]>;
    readonly tenantFilter?: boolean;
    ack(job: LeasedJob): Promise<void>;
    release(job: LeasedJob, runAt?: number): Promise<void>;
    extend(job: LeasedJob, leaseMs: number): Promise<boolean>;
    stats(): Promise<{
        due: number;
        delayed: number;
        leased: number;
        oldestDueMs: number | null;
        expiredLeases: number;
    }>;
    jobsFor?(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>>;
    tenantLag?(limit: number): Promise<Array<{
        tenantId: string;
        due: number;
        oldestDueMs: number;
    }>>;
    deleteTenant?(tenantId: string): Promise<number>;
}
```

### QuotaError

*class*

`beforeStart` refused a run.

```ts
class QuotaError extends Error {
    readonly code = "quota.exceeded";
    constructor(message: string);
}
```

### RateLimitError

*class*

Too many requests from outside for a tenant; the host answers 429 with Retry-After.

```ts
class RateLimitError extends Error {
    readonly retryAfterSeconds: number;
    readonly code = "rate.limited";
    constructor(retryAfterSeconds: number);
}
```

### redact

*function*

A copy of `value` with every occurrence of each secret replaced. Secrets
shorter than 4 characters aren't redacted inside other text: they would
mangle unrelated words, and are too short to be real secrets.

```ts
function redact<T>(value: T, secrets: readonly string[]): T;
```

### REDACTED

*const*

What a secret is replaced with wherever a run shows it.

```ts
const REDACTED = "\u2022\u2022\u2022\u2022\u2022\u2022";
```

### RESERVED_NAMESPACES

*const*

Names the runtime puts in every expression's scope; no step may take them.

```ts
const RESERVED_NAMESPACES: readonly [
    "vars",
    "run",
    "env",
    "secrets",
    "item",
    "index"
];
```

### RESERVED_PORTS

*const*

Ports reserved for later features: an `error` output on every step.

```ts
const RESERVED_PORTS: readonly [
    "error"
];
```

### RetryableError

*class*

Retrying may help: a timeout, a rate limit, a server error.

```ts
class RetryableError extends StepError {
    constructor(message: string, options?: {
        code?: string;
        retryAfterMs?: number;
        field?: string;
    });
}
```

### RunError

*interface*

Why a run failed: a code, a message and, when a step failed, its ID.

```ts
interface RunError {
    nodeId?: string;
    field?: string;
    code: string;
    message: string;
}
```

### RunEvent

*interface*

One thing that happened to a run, in the `kw.run-event/1` schema.
Stored with the run and passed to `runtime.on()` listeners.

```ts
interface RunEvent {
    schema: 'kw.run-event/1';
    id: string;
    type: RunEventType;
    at: string;
    tenantId: string;
    runId: string;
    workflowId: string;
    version: number | null;
    nodeId?: string;
    data?: Record<string, unknown>;
    hostRef?: string;
}
```

### RunEventType

*type*

Every event type a run emits.

```ts
type RunEventType = 'run.queued' | 'run.started' | 'run.waiting' | 'run.resumed' | 'run.paused' | 'run.cancelled' | 'run.succeeded' | 'run.failed' | 'run.filtered' | 'run.timed_out' | 'step.started' | 'step.succeeded' | 'step.failed' | 'step.skipped' | 'step.waiting' | 'loop.item' | 'flow.throttled' | 'flow.debounced' | 'flow.batched' | 'run.migrated' | 'branch.started' | 'branch.ended' | 'approval.requested' | 'approval.voted' | 'approval.reminded' | 'approval.escalated' | 'approval.decided' | 'approval.expired' | 'schedule.fired' | 'schedule.missed' | 'connection.needsReauth' | 'limit.reached';
```

### runExport

*function*

Builds the export. `sensitive` are paths like `form.phone` — a step ID (the
trigger's also covers the input) then a path, with `*` for any key — whose
values are replaced with "[masked]".

```ts
function runExport(o: {
    run: RunRecord;
    events?: RunEvent[];
    definition?: WorkflowDefinition | null;
    sensitive?: readonly string[];
    now?: Date;
}): RunExport;
```

### RunExport

*interface*

A run as exported for support (`kw.run-export/1`).

```ts
interface RunExport {
    schema: 'kw.run-export/1';
    exportedAt: string;
    runtime: {
        ran: string | null;
        exported: string;
    };
    run: RunRecord;
    events: RunEvent[];
    definition: WorkflowDefinition | null;
}
```

### RunFilter

*interface*

Which runs to list, count or delete: by workflow, status, mode, version and queued time.

```ts
interface RunFilter {
    workflowId?: string;
    status?: RunStatus | RunStatus[];
    mode?: RunMode;
    version?: number;
    trigger?: string;
    from?: string;
    to?: string;
    ids?: readonly string[];
    subject?: string;
    replays?: boolean;
}
```

### RunMode

*type*

A production run, or a test run from the editor.

```ts
type RunMode = 'production' | 'test';
```

### RunRecord

*interface*

A run, as hosts and the run inspector see it: its status, input, output, and
the record of every step (spec/runs.md).

```ts
interface RunRecord {
    id: string;
    tenantId: string;
    workflowId: string;
    version: number | null;
    definitionHash: string;
    schemaVersion: number;
    mode: RunMode;
    testMode?: TestMode;
    status: RunStatus;
    input: unknown;
    trigger: {
        nodeId: string;
        type: string;
    };
    idempotencyKey?: string;
    replayOf?: string;
    errorPathOf?: string;
    migratedFrom?: Array<{
        version: number | null;
        definitionHash: string;
        at: string;
        by: string;
    }>;
    rerunOf?: {
        runId: string;
        version: number | null;
        definitionHash: string;
    };
    parent?: {
        runId: string;
        nodeId: string;
        depth: number;
    };
    subjects?: string[];
    hostRef?: string;
    held?: true;
    queuedAt: string;
    startedAt?: string;
    endedAt?: string;
    activeMs: number;
    steps: Record<string, StepRecord>;
    waiting?: WaitRecord;
    waits?: WaitRecord[];
    error?: RunError;
    output?: unknown;
    runtimeVersion?: string;
    priority?: number;
    hashedPaths?: string[];
}
```

### RunState

*interface*

The runtime's private progress for a run, saved with it after every step.

```ts
interface RunState {
    next: {
        nodeId: string;
        from?: string;
    } | null;
    data: Record<string, unknown>;
    vars: Record<string, unknown>;
    loops: LoopFrame[];
    executed: number;
    loopExecuted?: number;
    attempt: number;
    secretsUsed?: string[];
    retrying?: boolean;
    skip?: {
        nodeId: string;
        output: unknown;
        port: string;
        by: string;
    };
    test?: {
        outcomes?: Record<string, string>;
        pins?: Record<string, unknown>;
        breakpoints?: string[];
        pausedAt?: string;
        released?: string;
    };
    resume?: {
        by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow';
        payload?: unknown;
    };
    activeSince?: number;
    branches?: Branch[];
    joins?: Record<string, {
        arrived: string[];
        ready?: boolean;
        fired?: boolean;
    }>;
    resumes?: Record<string, NonNullable<RunState['resume']>>;
    tick?: number;
    flow?: {
        debounce?: {
            key: string;
            n: number;
        };
        throttled?: boolean;
    };
    after?: boolean;
}
```

### RunStateError

*class*

The run isn't in a state that allows this action.

```ts
class RunStateError extends Error {
    readonly code = "run.state";
    constructor(message: string);
}
```

### RunStatus

*type*

Where a run is. `FINAL_STATUSES` are the ones it ends in.

```ts
type RunStatus = 'queued' | 'running' | 'waiting' | 'paused' | 'succeeded' | 'failed' | 'filtered' | 'cancelled' | 'timed_out';
```

### Runtime

*type*

The runtime `createRuntime` returns.

```ts
type Runtime = ReturnType<typeof createRuntime>;
```

### RUNTIME_VERSION

*const*

This release of

```ts
const RUNTIME_VERSION: string;
```

### RuntimeOptions

*interface*

Options for `createRuntime`: the host's storage, queue and credentials
adapters, extra handlers, limits and hooks.

```ts
interface RuntimeOptions {
    storage: StorageAdapter;
    queue: QueueAdapter;
    credentials?: CredentialsAdapter;
    registry?: StepRegistry;
    handlers?: Record<string, StepHandler>;
    samples?: Record<string, SampleHandler>;
    limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>);
    env?: Record<string, unknown>;
    redactEnv?: readonly string[];
    allowedSteps?: (tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>;
    paused?: (tenantId: string, workflowId: string) => boolean | Promise<boolean>;
    beforeStart?: (info: StartInfo) => void | {
        hostRef?: string;
    } | Promise<void | {
        hostRef?: string;
    }>;
    dedupeMs?: number;
    tenantConcurrency?: number | ((tenantId: string) => number);
    pools?: Record<string, readonly string[]>;
    workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined);
    checkDecision?: (form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => {
        values: Record<string, unknown>;
        issues: DecisionIssue[];
    };
    inboundLimit?: InboundLimit;
    loadWorkflow?: (tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>;
    calendars?: (tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>;
    deliverApproval?: (delivery: ApprovalDelivery) => void | Promise<void>;
    approvalLink?: (info: {
        token: string;
        decision: 'approved' | 'rejected';
        tenantId: string;
        runId: string;
    }) => string;
    dontStore?: readonly string[] | ((run: {
        tenantId: string;
        workflowId: string;
    }) => readonly string[] | null | undefined);
    audit?: (event: AuditEvent) => void | Promise<void>;
    maxDeliveries?: number;
    clock?: Clock;
    logger?: Logger;
    tracer?: Tracer;
    metrics?: Metrics;
}
```

### safeEqual

*function*

Constant-time comparison of two strings.

```ts
function safeEqual(a: string, b: string): boolean;
```

### sampleDecisionValues

*function*

Values that pass the form, for test runs that choose an outcome.

```ts
function sampleDecisionValues(form: DecisionForm): Record<string, unknown>;
```

### sampleFromSchema

*function*

A plausible value for a JSON Schema, for dry-run outputs: the first
enum value, a sample string, number or date, or an object or one-item list
of samples.

```ts
function sampleFromSchema(schema: JsonSchema | undefined, key?: string, depth?: number): unknown;
```

### SampleHandler

*type*

A sample output for dry runs; defaults to one built from the manifest's output schema.

```ts
type SampleHandler = (ctx: StepContext) => unknown;
```

### ScheduleRecord

*interface*

An active schedule trigger: its cron and time zone, the next tick due, and
what to do about ticks missed while no worker ran.

```ts
interface ScheduleRecord {
    tenantId: string;
    workflowId: string;
    definitionHash: string;
    cron: string;
    timezone: string;
    missed: 'once' | 'all' | 'skip';
    nextAt: string;
}
```

### SCHEMA_VERSION

*const*

The format version this package writes and understands.

```ts
const SCHEMA_VERSION = 1;
```

### schemaIssues

*function*

Where and why `value` doesn't fit `schema`, as `path: message`; empty when it fits.

```ts
function schemaIssues(schema: JsonSchema | undefined, value: unknown, path?: string): string[];
```

### SettingsField

*interface*

A setting, as a field of the MIT form renderer draws it: the
`@kraftwizard/forms-core` field definition, plus three workflow keys.

```ts
interface SettingsField {
    id: string;
    name: string;
    type: string;
    props: {
        label: string;
        required?: boolean;
        placeholder?: string;
        helperText?: string;
        options?: Array<{
            label: string;
            value: string;
        } | string>;
        min?: number;
        max?: number;
        rows?: number;
        columnSpan?: number;
    };
    defaultValue?: unknown;
    template?: boolean;
    source?: string;
    connection?: ConnectionType;
}
```

### sha256

*function*

SHA-256 of a string's UTF-8 bytes, as lowercase hex.

```ts
function sha256(text: string): string;
```

### signWebhook

*function*

The signature for a delivery, as `v1,<base64>`. A `whsec_` secret is base64; any other is used as text.

```ts
function signWebhook(secret: string, id: string, timestamp: number | string, body: string): Promise<string>;
```

### Span

*interface*

A span from a `Tracer`: `kw.job` for one job, `kw.step`
for one step attempt inside it, and `kw.run` for a whole run, from when it
started to when it ended, recorded as it ends.

```ts
interface Span {
    setAttribute?(key: string, value: string | number | boolean): void;
    recordError?(error: unknown): void;
    end(): void;
}
```

### StartInfo

*interface*

What `beforeStart` is told about a run about to be queued.

```ts
interface StartInfo {
    tenantId: string;
    workflowId: string;
    mode: RunMode;
    source: StartSource;
    replayOf?: string;
    rerunOf?: RunRecord['rerunOf'];
    errorPathOf?: string;
    parent?: RunRecord['parent'];
    hostRef?: string;
}
```

### StartOptions

*interface*

Options for starting a run: its tenant, mode and idempotency key, and for
test runs, pinned outputs and wait outcomes.

```ts
interface StartOptions {
    tenantId: string;
    source?: StartSource;
    hostRef?: string;
    idempotencyKey?: string;
    mode?: RunMode;
    testMode?: TestMode;
    outcomes?: Record<string, string>;
    pins?: Record<string, unknown>;
    breakpoints?: readonly string[];
    allowedSteps?: readonly string[] | null;
    replayOf?: string;
    errorPathOf?: string;
    parent?: RunRecord['parent'];
    rerunOf?: RunRecord['rerunOf'];
    batchOf?: boolean;
    notBefore?: number;
    preview?: boolean;
    previewIgnored?: boolean;
    subjects?: readonly string[];
}
```

### StartSource

*type*

What started a run (`beforeStart`): a trigger — `manual`, `form`,
`webhook`, `schedule`, `event` (an app event, `emit()`), `email` or
`record` (a polled record change) — or a run already there: a `replay` or
`rerun` of it, its `errorPath` workflow, or a `subworkflow` it calls.

```ts
type StartSource = 'manual' | 'form' | 'webhook' | 'schedule' | 'event' | 'email' | 'record' | 'replay' | 'rerun' | 'errorPath' | 'subworkflow';
```

### STEP_ID

*const*

A step ID: an identifier, so `{{id.path}}` can read it.

```ts
const STEP_ID: RegExp;
```

### StepContext

*interface*

What a handler receives.

```ts
interface StepContext {
    tenantId: string;
    runId: string;
    workflowId: string;
    node: WorkflowNode;
    manifest: StepManifest;
    settings: Record<string, unknown>;
    raw: Record<string, unknown>;
    attempt: number;
    idempotencyKey: string;
    limits: Readonly<Limits>;
    signal: AbortSignal;
    mode: RunMode;
    dry: boolean;
    resumed?: {
        by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow';
        payload?: unknown;
    };
    outcome?: string;
    suspend(o: {
        timeoutSeconds: number;
    }): {
        token: string;
        wait: {
            wait: WaitRequest;
        };
    };
    render(template: string, encode?: (value: unknown) => string): string;
    value(template: string): unknown;
    secret(name: string): Promise<string | undefined>;
    connection(connectionId: string): Promise<Connection>;
    needsReauth(connectionId: string, reason: string): Promise<void>;
    log: Logger;
    env: Record<string, unknown>;
    timezone: string;
    addTime(amount: number, unit: string): Date;
    from?: string;
    joined?: string[];
    now(): Date;
    loopResult?: {
        count: number;
        results: LoopFrame['results'];
        failed: number;
    };
}
```

### StepError

*class*

An error a step throws to say how it failed and whether retrying can help.

```ts
class StepError extends Error {
    readonly code: string;
    readonly retryable: boolean;
    readonly retryAfterMs?: number | undefined;
    readonly field?: string | undefined;
    constructor(message: string, code: string, retryable: boolean, retryAfterMs?: number | undefined, field?: string | undefined);
}
```

### StepGroup

*type*

The palette group a step is listed under.

```ts
type StepGroup = 'Triggers' | 'Logic' | 'Actions' | 'AI' | 'Utilities';
```

### StepHandler

*type*

Runs one step type on the server. Registered with the runtime by
step type; the editor never imports one.

```ts
type StepHandler = (ctx: StepContext) => StepResult | Promise<StepResult>;
```

### StepManifest

*interface*

A step type's serialisable description: its label, group, icon, ports and settings fields.

```ts
interface StepManifest {
    type: string;
    version: number;
    label: string;
    group: StepGroup;
    icon: string;
    description: string;
    trigger?: boolean;
    ports: StepPort[] | ((settings: Record<string, unknown>) => StepPort[]);
    settings: SettingsField[];
    output: JsonSchema;
    outputFor?: (settings: Record<string, unknown>) => JsonSchema;
    event?: string;
    external?: boolean;
    wait?: WaitKind;
    partner?: boolean;
    docsUrl?: string;
    migrate?: (settings: Record<string, unknown>, fromVersion: number) => Record<string, unknown>;
}
```

### StepPort

*interface*

One output of a step: the `port` an edge leaves from, and its label on the canvas.

```ts
interface StepPort {
    id: string;
    label: string;
}
```

### StepRecord

*interface*

A step's result in a run: its status, the port it took, its output (or a
`$ref` to a stored one) and every attempt.

```ts
interface StepRecord {
    status: 'running' | 'succeeded' | 'failed' | 'skipped' | 'waiting';
    port?: string;
    output?: unknown;
    outputRef?: string;
    attempts: Attempt[];
    iterations?: Array<{
        index: number;
        status: 'succeeded' | 'failed';
        output?: unknown;
    }>;
    skipReason?: 'branch' | 'disabled';
    warning?: string;
    pinned?: boolean;
    manual?: {
        by: string;
        at: string;
    };
    childRunId?: string;
}
```

### StepRegistry

*class*

The step manifests by type. Starts empty; `createStepRegistry` starts with the built-ins.

```ts
class StepRegistry {
    private readonly manifests;
    private readonly appEvents;
    constructor(manifests?: Iterable<StepManifest>);
    register(manifest: StepManifest): this;
    get(type: string): StepManifest | undefined;
    has(type: string): boolean;
    list(): StepManifest[];
    registerEvent(e: AppEventType): this;
    event(type: string): AppEventType | undefined;
    events(): AppEventType[];
    allowedTypes(allowlist: readonly string[] | null | undefined): Set<string>;
}
```

### StepResult

*type*

What a handler returns: an output and port, a wait, an end, a filtered run, or items to loop over.

```ts
type StepResult = {
    output?: unknown;
    port?: string;
    warning?: string;
    vars?: Record<string, unknown>;
} | {
    wait: WaitRequest;
} | {
    end: {
        status: 'succeeded' | 'failed';
        message?: string;
    };
} | {
    filtered: true;
    output?: unknown;
} | {
    loop: {
        items: unknown[];
    };
};
```

### StorageAdapter

*interface*

Storage: runs, their state and events, definition snapshots,
activations, schedules and blobs. Every call is tenant-scoped.

```ts
interface StorageAdapter {
    putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void>;
    getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null>;
    createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{
        run: RunRecord;
        created: boolean;
    }>;
    getRun(tenantId: string, runId: string): Promise<StoredRun | null>;
    saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean>;
    readonly outbox?: QueueAdapter;
    stuckRuns?(o: {
        quietBefore: string;
        limit: number;
    }): Promise<Array<{
        tenantId: string;
        runId: string;
    }>>;
    prune?(o: {
        now: string;
        limit: number;
    }): Promise<{
        counters: number;
        claims: number;
        blobs: number;
    }>;
    pruneRuns?(o: {
        before: string;
        tenantId?: string;
        limit: number;
    }): Promise<Record<string, number>>;
    openRuns?(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>;
    listRuns(tenantId: string, filter: RunFilter, page: {
        cursor?: string;
        limit: number;
    }): Promise<Page<RunRecord>>;
    countRuns(tenantId: string, filter: RunFilter): Promise<number>;
    listEvents(tenantId: string, runId: string): Promise<RunEvent[]>;
    findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{
        runId: string;
        wait: WaitRecord;
    }>>;
    findTokenWait(tokenHash: string): Promise<{
        tenantId: string;
        runId: string;
    } | null>;
    readonly multipleWaits?: boolean;
    deleteRuns(tenantId: string, filter: RunFilter): Promise<number>;
    putBlob(tenantId: string, runId: string, data: string): Promise<string>;
    getBlob(tenantId: string, ref: string): Promise<string | null>;
    deleteBlob?(tenantId: string, ref: string): Promise<void>;
    setActivation(activation: Activation | {
        tenantId: string;
        workflowId: string;
        definitionHash: null;
    }): Promise<void>;
    getActivation(tenantId: string, workflowId: string): Promise<Activation | null>;
    findEventListeners(tenantId: string, eventType: string): Promise<Activation[]>;
    putSchedule(schedule: ScheduleRecord): Promise<void>;
    deleteSchedule(tenantId: string, workflowId: string): Promise<void>;
    dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]>;
    claimSchedules?(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]>;
    advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean>;
    claimOnce(key: string, ttlMs: number): Promise<boolean>;
    releaseClaim?(key: string): Promise<void>;
    bump?(key: string, by: number, ttlMs: number): Promise<number>;
    exportTenant?(tenantId: string): Promise<TenantData>;
    deleteTenant?(tenantId: string): Promise<void>;
}
```

### StoredRun

*interface*

A run as storage holds it: the record, the runtime's private state and a
revision for optimistic concurrency.

```ts
interface StoredRun {
    run: RunRecord;
    state: RunState;
    rev: number;
}
```

### switchPorts

*function*

Switch's outputs: one per case — a line of `cases`, or a case of `rules` when it matches by conditions — plus Other.

```ts
function switchPorts(settings: Record<string, unknown>): StepPort[];
```

### systemClock

*const*

The real clock: `Date.now()`.

```ts
const systemClock: Clock;
```

### TenantData

*interface*

What a storage adapter holds for one tenant.

```ts
interface TenantData {
    definitions: Array<{
        hash: string;
        definition: WorkflowDefinition;
    }>;
    activations: Activation[];
    schedules: ScheduleRecord[];
    runs: Array<{
        run: RunRecord;
        state: RunState;
        events: RunEvent[];
        blobs: Record<string, string>;
    }>;
}
```

### TenantExport

*interface*

A tenant's data as `runtime.exportTenant` returns it: JSON, for GDPR export.

```ts
interface TenantExport extends TenantData {
    schema: 'kw.tenant-export/1';
    tenantId: string;
    exportedAt: string;
}
```

### TestCase

*interface*

A saved test: input and choices, and what to expect.

```ts
interface TestCase {
    id: string;
    name: string;
    input: unknown;
    outcomes?: Record<string, string>;
    pins?: Record<string, unknown>;
    expect: {
        status?: string;
        ran?: string[];
        skipped?: string[];
        outputs?: Record<string, unknown>;
    };
}
```

### testCaseProblems

*function*

What's wrong with a definition's saved tests, as `[path, message]` pairs under `/tests`.

```ts
function testCaseProblems(tests: unknown, stepIds: Set<string>): Array<[
    string,
    string
]>;
```

### TestCaseResult

*interface*

How one saved test went.

```ts
interface TestCaseResult {
    id: string;
    name: string;
    pass: boolean;
    failures: string[];
    runId?: string;
}
```

### TestMode

*type*

How a test run treats steps that call outside services: `dry` uses sample
outputs, `live` calls them.

```ts
type TestMode = 'dry' | 'live';
```

### TimeUnit

*type*

The units a delay or timeout can count in: plain time, or working time.

```ts
type TimeUnit = 'minutes' | 'hours' | 'days' | 'workingHours' | 'workingDays';
```

### TokenError

*class*

A resume token that is unknown, already used or expired.

```ts
class TokenError extends Error {
    readonly code: 'token.invalid' | 'token.used' | 'token.expired';
    constructor(code: 'token.invalid' | 'token.used' | 'token.expired', message: string);
}
```

### topoOrder

*function*

Steps in an order where each comes after every step that leads to it.
Steps in a cycle are left out, so `order.length < nodes.length` means a cycle.

```ts
function topoOrder(def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, index?: GraphIndex): string[];
```

### Tracer

*interface*

An OpenTelemetry-compatible tracer; `otelTracer` in ./ops adapts OpenTelemetry's. Attributes carry IDs, never payloads.

```ts
interface Tracer {
    startSpan(name: string, attributes: Record<string, string | number | boolean>, options?: {
        parent?: Span;
        startTime?: number;
    }): Span;
}
```

### validate

*function*

Every problem in a definition, as structured issues. Migrates a
copy first, so older formats validate too.

```ts
function validate(input: unknown, options?: ValidateOptions): ValidationResult;
```

### ValidateOptions

*interface*

Options for `validate`: the step manifests to check against and the steps this tenant may use.

```ts
interface ValidateOptions {
    registry?: StepRegistry;
    allowedSteps?: readonly string[] | null;
}
```

### ValidationIssue

*interface*

One problem `validate` found, with a stable code and where it is in the definition.

```ts
interface ValidationIssue {
    code: IssueCode;
    level: IssueLevel;
    message: string;
    nodeId?: string;
    edgeId?: string;
    field?: string;
    path?: string;
}
```

### ValidationResult

*interface*

What `validate` returns: every issue, and `ok` when none of them is an error.

```ts
interface ValidationResult {
    ok: boolean;
    issues: ValidationIssue[];
}
```

### ValueChange

*interface*

One value that differs: where, and what it was and is (undefined when absent).

```ts
interface ValueChange {
    path: string;
    before: unknown;
    after: unknown;
}
```

### valueChanges

*function*

The paths where two values differ, down through objects and lists.

```ts
function valueChanges(before: unknown, after: unknown, path?: string): ValueChange[];
```

### verifyWebhook

*function*

Whether a request is signed by one of `secrets`, within the tolerance.

```ts
function verifyWebhook(secrets: string[], h: {
    id?: string;
    timestamp?: string;
    signature?: string;
}, body: string, o?: {
    now?: number;
    toleranceSeconds?: number;
}): Promise<boolean>;
```

### WaitKind

*type*

How a step waits.

```ts
type WaitKind = 'delay' | 'event' | 'approval' | 'callback' | 'workflow';
```

### WaitRecord

*interface*

What a waiting run is waiting for: a time, an app event or an approval, with its deadline.

```ts
interface WaitRecord {
    id: string;
    nodeId: string;
    kind: WaitKind;
    since: string;
    resumeAt?: string;
    deadline?: string;
    timeoutPort?: string;
    event?: {
        type: string;
        matchKey: string;
        matchValue: string;
    };
    approver?: string;
    message?: string;
    form?: DecisionForm;
    tokenHashes?: string[];
    iteration?: number;
    child?: string;
    approvers?: string[];
    rule?: {
        kind: 'any' | 'all' | 'count';
        required?: number;
    };
    votes?: ApprovalVote[];
    tokenApprovers?: Record<string, string>;
    remindEveryMs?: number;
    escalateAt?: string;
    escalateTo?: string;
    escalatedTo?: string;
    links?: boolean;
}
```

### WaitRequest

*type*

What a wait step asks the runtime to wait for: a time, an app event or an approval.

```ts
type WaitRequest = {
    kind: 'delay';
    until: Date;
} | {
    kind: 'event';
    event: {
        type: string;
        matchKey: string;
        matchValue: string;
    };
    deadline: Date;
    timeoutPort: string;
} | {
    kind: 'approval';
    approver: string;
    message: string;
    deadline: Date;
    timeoutPort: string;
    links: boolean;
    form?: DecisionForm;
    approvers?: string[];
    rule?: {
        kind: 'any' | 'all' | 'count';
        required?: number;
    };
    remindEveryMs?: number;
    escalate?: {
        at: Date;
        to: string;
    };
} | {
    kind: 'callback';
    tokenHash: string;
    deadline: Date;
} | {
    kind: 'workflow';
    runId: string;
    deadline: Date;
};
```

### WebhookHandlerOptions

*interface*

Options for `createWebhookHandler`: the runtime and storage to start
runs with, and where the signing secrets come from.

```ts
interface WebhookHandlerOptions {
    runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'> & Partial<Pick<ReturnType<typeof createRuntime>, 'inbound'>>;
    storage: StorageAdapter;
    credentials?: CredentialsAdapter;
    clock?: Clock;
    toleranceSeconds?: number | ((tenantId: string) => number);
    payloadBytes?: number;
    pollMs?: number;
}
```

### WebhookRequest

*interface*

An incoming webhook delivery, as the host passes it to `handle()`: the
tenant and workflow it is for, and the raw request.

```ts
interface WebhookRequest {
    tenantId: string;
    workflowId: string;
    method: string;
    headers: Record<string, string | undefined> | Headers;
    query?: Record<string, string>;
    body: string;
}
```

### WebhookResponse

*interface*

What to answer a webhook delivery with: an HTTP status, and the run ID, a
duplicate flag or an error — or, for a trigger set to answer with a step's
output, that output.

```ts
interface WebhookResponse {
    status: number;
    body: {
        runId?: string;
        duplicate?: boolean;
        error?: string;
        retryAfterSeconds?: number;
        [key: string]: unknown;
    };
    headers?: Record<string, string>;
}
```

### WorkflowDefinition

*interface*

A workflow, as a host stores it.

```ts
interface WorkflowDefinition {
    $schema?: string;
    id: string;
    schemaVersion: number;
    version?: number;
    name: string;
    description?: string;
    settings?: WorkflowSettings;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
    requires?: string[];
    layout?: CanvasLayout;
    tests?: TestCase[];
    meta?: Record<string, unknown>;
}
```

### WorkflowEdge

*interface*

A connection from one step's output to another step. `port` names the
output on steps with more than one: `true`/`false`, `case0`…`default`,
`approved`/`rejected`/`expired`, `received`/`timeout`, `each`/`done`.

```ts
interface WorkflowEdge {
    id: string;
    from: string;
    to: string;
    port?: string;
}
```

### WorkflowNode

*interface*

One step. Its `id` is stable and names its output: `{{enrich.body}}`.

```ts
interface WorkflowNode {
    id: string;
    type: string;
    name?: string;
    typeVersion?: number;
    settings: Record<string, unknown>;
    options?: NodeOptions;
    disabled?: boolean;
    x?: number;
    y?: number;
    meta?: Record<string, unknown>;
}
```

### workflowSchema

*const*

The workflow format as JSON Schema, the same document as `@kraftwizard/workflow-core/schema.json`.

```ts
const workflowSchema: Readonly<Record<string, unknown>>;
```

### WorkflowSettings

*interface*

Workflow-wide settings: time zone, default retries, run limits and the error path.

```ts
interface WorkflowSettings {
    timezone?: string;
    retries?: number;
    limits?: {
        activeSeconds?: number;
        totalSeconds?: number;
    };
    errorPath?: ErrorPath;
    calendar?: BusinessCalendar | string;
    flow?: FlowControl;
    host?: Record<string, unknown>;
}
```

### zonedTime

*function*

The instant a wall time happens in `timeZone`: the first one if it happens
twice, or the matching time after the gap if it is skipped.

```ts
function zonedTime(wall: number, timeZone: string): number;
```

## `@kraftwizard/workflow-core/runtime`

### ApprovalDelivery

*interface*

An approval to send to its approvers: each one's single-use token,
and approve and reject links when the host builds them (`approvalLink`).
Tokens reach this hook only — never an event, a log or storage, which
keeps only their hashes. `kind` says why: a new request, a reminder for
those who haven't decided, or an escalation.

```ts
interface ApprovalDelivery {
    kind: 'requested' | 'reminded' | 'escalated';
    tenantId: string;
    runId: string;
    workflowId: string;
    nodeId: string;
    waitId: string;
    message?: string;
    deadline?: string;
    form?: DecisionForm;
    to: Array<{
        approver: string;
        token: string;
        links?: {
            approve: string;
            reject: string;
        };
    }>;
}
```

### Clock

*interface*

The time source the runtime and adapters read, so tests can control it.

```ts
interface Clock {
    now(): number;
}
```

### createRuntime

*function*

Creates a workflow runtime over the host's storage and queue: it starts,
runs, waits, retries and inspects runs. Steps run when the host
calls `work()` or `drain()`.

```ts
function createRuntime(options: RuntimeOptions): {
    start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>;
    startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{
        run: RunRecord;
        created: boolean;
    }>;
    test: (definition: unknown, input: unknown, o: Omit<StartOptions, "mode"> & {
        onEvent?: EventListener;
    }) => Promise<RunRecord>;
    continueTest: (tenantId: string, runId: string, o?: {
        stop?: boolean;
        onEvent?: EventListener;
    }) => Promise<RunRecord>;
    runTestCases: (definition: unknown, o: {
        tenantId: string;
        testMode?: TestMode;
        cases?: TestCase[];
    }) => Promise<TestCaseResult[]>;
    inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{
        nodeId: string;
        change: "removed" | "changed";
        runs: number;
        versions: Array<number | null>;
    }>>;
    get: (tenantId: string, runId: string) => Promise<RunRecord | null>;
    list: (tenantId: string, filter?: RunFilter, page?: {
        cursor?: string;
        limit?: number;
    }) => Promise<Page<RunRecord>>;
    events: (tenantId: string, runId: string) => Promise<RunEvent[]>;
    cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    resumeHeld: (tenantId: string, o?: {
        workflowId?: string;
        by?: string | Actor;
    }) => Promise<number>;
    retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
    rerun: (tenantId: string, runId: string, o?: {
        definition?: unknown;
        by?: string | Actor;
    }) => Promise<RunRecord>;
    migrateRuns: (tenantId: string, o: {
        workflowId: string;
        to: unknown;
        mapping?: Record<string, string>;
        runIds?: readonly string[];
        by?: string | Actor;
    }) => Promise<{
        migrated: string[];
        skipped: Array<{
            runId: string;
            reason: string;
        }>;
    }>;
    resumeWait: (token: string, payload?: {
        decision?: "approved" | "rejected";
        by?: string;
        comment?: string;
        values?: Record<string, unknown>;
        [key: string]: unknown;
    }) => Promise<RunRecord>;
    decide: (tenantId: string, runId: string, decision: "approved" | "rejected", byOrOptions?: string | Actor | {
        by?: string | Actor;
        comment?: string;
        values?: Record<string, unknown>;
        nodeId?: string;
        override?: boolean;
    }, commentArg?: string) => Promise<RunRecord>;
    skip: (tenantId: string, runId: string, o: {
        output: unknown;
        port?: string;
        by?: string | Actor;
    }) => Promise<RunRecord>;
    exportRun: (tenantId: string, runId: string, o?: {
        sensitive?: readonly string[];
    }) => Promise<RunExport>;
    emit: (type: string, payload: Record<string, unknown>, o: {
        tenantId: string;
        idempotencyKey?: string;
    }) => Promise<{
        started: RunRecord[];
        resumed: string[];
    }>;
    activate: (input: unknown, o: {
        tenantId: string;
        missed?: "once" | "all" | "skip";
        by?: string | Actor;
    }) => Promise<Activation>;
    deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>;
    runSchedules: (o?: {
        batch?: number;
        concurrency?: number;
        maxBatches?: number;
    }) => Promise<number>;
    sweep: (o?: {
        quietMs?: number;
        limit?: number;
    }) => Promise<number>;
    prune: (o?: {
        batch?: number;
        maxBatches?: number;
    }) => Promise<{
        counters: number;
        claims: number;
        blobs: number;
    }>;
    pruneRuns: (o: {
        olderThan: number | string | Date | ((tenantId: string) => number | null | undefined);
        tenantId?: string | readonly string[];
        batch?: number;
        by?: string | Actor;
    }) => Promise<number>;
    observe: (o?: {
        limit?: number;
    }) => Promise<void>;
    drain: (o?: {
        maxJobs?: number;
        schedules?: boolean;
        pool?: string;
    }) => Promise<number>;
    work: (o?: {
        concurrency?: number;
        pollMs?: number;
        leaseMs?: number;
        scheduleEveryMs?: number;
        sweepEveryMs?: number;
        metricsEveryMs?: number;
        pruneEveryMs?: number;
        pool?: string;
    }) => {
        stop(so?: {
            deadlineMs?: number;
        }): Promise<void>;
        readonly inflight: number;
    };
    usage: (tenantId: string, o?: {
        from?: string;
        to?: string;
    }) => Promise<{
        production: number;
        test: number;
        replays: number;
    }>;
    health: () => Promise<{
        ok: boolean;
        queue: {
            due: number;
            delayed: number;
            leased: number;
            oldestDueMs: number | null;
            expiredLeases: number;
        };
        warnings: {
            code: "sweep.stale" | "sweep.unsupported";
            message: string;
        }[];
    }>;
    liveness: () => {
        ok: boolean;
        workers: number;
        stalledMs: number;
    };
    readiness: (o?: {
        timeoutMs?: number;
    }) => Promise<{
        ok: boolean;
        checks: Record<"storage" | "queue", {
            ok: boolean;
            ms: number;
            error?: string;
        }>;
    }>;
    inbound: (r: InboundRequest) => Promise<void>;
    webhooks: (o?: Omit<WebhookHandlerOptions, "runtime" | "storage">) => (req: WebhookRequest) => Promise<WebhookResponse>;
    deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>;
    eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>;
    exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>;
    deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>;
    on: (type: RunEventType | "*", fn: EventListener) => () => void;
    registry: StepRegistry;
};
```

### DEFAULT_LIMITS

*const*

The limits a runtime uses where the host doesn't set its own.

```ts
const DEFAULT_LIMITS: Readonly<Limits>;
```

### EventListener

*type*

Receives run events from `runtime.on()` as they happen.

```ts
type EventListener = (event: RunEvent) => void;
```

### Limits

*interface*

Runtime limits (section 10.9's starting defaults, Q10).
Each can be changed per runtime and per tenant; each breach has a typed
error code and an event.

```ts
interface Limits {
    payloadBytes: number;
    inlineOutputBytes: number;
    outputBytes: number;
    stepsPerRun: number;
    countLoopIterations: boolean;
    loopStepsPerRun: number;
    loopItems: number;
    activeSeconds: number;
    totalSeconds: number;
    waitSeconds: number;
    httpTimeoutSeconds: number;
    httpMaxTimeoutSeconds: number;
    httpResponseBytes: number;
    webhookToleranceSeconds: number;
    retries: number;
    stepTimeoutSeconds: number;
    subworkflowDepth: number;
    stateBytes: number;
    definitionBytes: number;
    renderMs: number;
}
```

### MemoryQueue

*class*

A fair in-process queue. Each tenant's jobs get increasing ranks from the
point the tenant joined, so a tenant with 100,000 jobs queued and one with
10 take turns rather than the small one waiting behind the backlog.

```ts
class MemoryQueue implements QueueAdapter {
    private readonly clock;
    private jobs;
    private nextRank;
    private floor;
    private seq;
    constructor(clock?: Clock);
    readonly tenantFilter = true;
    deleteTenant(tenantId: string): Promise<number>;
    enqueue(job: Omit<Job, 'id'> & {
        id?: string;
    }, runAt?: number): Promise<void>;
    add(job: Omit<Job, 'id'> & {
        id?: string;
    }, runAt?: number): void;
    dequeue(o: DequeueOptions): Promise<LeasedJob[]>;
    ack(job: LeasedJob): Promise<void>;
    ackNow(job: LeasedJob): void;
    tenantLag(limit: number): Promise<Array<{
        tenantId: string;
        due: number;
        oldestDueMs: number;
    }>>;
    jobsFor(tenantId: string, runId: string): Promise<Array<Pick<Job, 'kind' | 'waitId'>>>;
    release(job: LeasedJob, runAt?: number): Promise<void>;
    extend(job: LeasedJob, leaseMs: number): Promise<boolean>;
    stats(): Promise<{
        due: number;
        delayed: number;
        leased: number;
        oldestDueMs: number | null;
        expiredLeases: number;
    }>;
    nextDueAt(): number | null;
    get size(): number;
}
```

### MemoryStorage

*class*

An in-memory `StorageAdapter`, for tests, examples and single-process
prototypes. Everything is lost when the process exits.

```ts
class MemoryStorage implements StorageAdapter {
    private readonly clock;
    private definitions;
    private runs;
    private events;
    private blobs;
    private activations;
    private schedules;
    private claims;
    private order;
    constructor(clock?: Clock, options?: {
        outbox?: MemoryQueue;
        onCreateRun?: CreateRunHook;
    });
    private readonly onCreateRun?;
    readonly outbox?: MemoryQueue;
    private key;
    private write;
    putDefinition(tenantId: string, hash: string, definition: WorkflowDefinition): Promise<void>;
    getDefinition(tenantId: string, hash: string): Promise<WorkflowDefinition | null>;
    createRun(run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite): Promise<{
        run: RunRecord;
        created: boolean;
    }>;
    getRun(tenantId: string, runId: string): Promise<StoredRun | null>;
    saveRun(stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite): Promise<boolean>;
    prune(o: {
        now: string;
        limit: number;
    }): Promise<{
        counters: number;
        claims: number;
        blobs: number;
    }>;
    pruneRuns(o: {
        before: string;
        tenantId?: string;
        limit: number;
    }): Promise<Record<string, number>>;
    openRuns(): Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>;
    stuckRuns(o: {
        quietBefore: string;
        limit: number;
    }): Promise<Array<{
        tenantId: string;
        runId: string;
    }>>;
    listRuns(tenantId: string, filter: RunFilter, page: {
        cursor?: string;
        limit: number;
    }): Promise<Page<RunRecord>>;
    countRuns(tenantId: string, filter: RunFilter): Promise<number>;
    listEvents(tenantId: string, runId: string): Promise<RunEvent[]>;
    readonly multipleWaits = true;
    findEventWaits(tenantId: string, eventType: string, payload?: Record<string, unknown>): Promise<Array<{
        runId: string;
        wait: WaitRecord;
    }>>;
    findTokenWait(tokenHash: string): Promise<{
        tenantId: string;
        runId: string;
    } | null>;
    deleteRuns(tenantId: string, filter: RunFilter): Promise<number>;
    exportTenant(tenantId: string): Promise<TenantData>;
    deleteTenant(tenantId: string): Promise<void>;
    putBlob(tenantId: string, runId: string, data: string): Promise<string>;
    getBlob(tenantId: string, ref: string): Promise<string | null>;
    deleteBlob(tenantId: string, ref: string): Promise<void>;
    setActivation(a: Activation | {
        tenantId: string;
        workflowId: string;
        definitionHash: null;
    }): Promise<void>;
    getActivation(tenantId: string, workflowId: string): Promise<Activation | null>;
    findEventListeners(tenantId: string, eventType: string): Promise<Activation[]>;
    putSchedule(s: ScheduleRecord): Promise<void>;
    deleteSchedule(tenantId: string, workflowId: string): Promise<void>;
    dueSchedules(now: string, limit: number): Promise<ScheduleRecord[]>;
    advanceSchedule(tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string): Promise<boolean>;
    private claimed;
    claimSchedules(now: string, limit: number, leaseMs: number): Promise<ScheduleRecord[]>;
    claimOnce(key: string, ttlMs: number): Promise<boolean>;
    releaseClaim(key: string): Promise<void>;
    private counters;
    bump(key: string, by: number, ttlMs: number): Promise<number>;
}
```

### Metrics

*interface*

Metrics hooks.

```ts
interface Metrics {
    counter(name: string, value: number, attributes?: Record<string, string>): void;
    histogram(name: string, value: number, attributes?: Record<string, string>): void;
    gauge?(name: string, value: number, attributes?: Record<string, string>): void;
}
```

### Runtime

*type*

The runtime `createRuntime` returns.

```ts
type Runtime = ReturnType<typeof createRuntime>;
```

### RuntimeOptions

*interface*

Options for `createRuntime`: the host's storage, queue and credentials
adapters, extra handlers, limits and hooks.

```ts
interface RuntimeOptions {
    storage: StorageAdapter;
    queue: QueueAdapter;
    credentials?: CredentialsAdapter;
    registry?: StepRegistry;
    handlers?: Record<string, StepHandler>;
    samples?: Record<string, SampleHandler>;
    limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>);
    env?: Record<string, unknown>;
    redactEnv?: readonly string[];
    allowedSteps?: (tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>;
    paused?: (tenantId: string, workflowId: string) => boolean | Promise<boolean>;
    beforeStart?: (info: StartInfo) => void | {
        hostRef?: string;
    } | Promise<void | {
        hostRef?: string;
    }>;
    dedupeMs?: number;
    tenantConcurrency?: number | ((tenantId: string) => number);
    pools?: Record<string, readonly string[]>;
    workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined);
    checkDecision?: (form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => {
        values: Record<string, unknown>;
        issues: DecisionIssue[];
    };
    inboundLimit?: InboundLimit;
    loadWorkflow?: (tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>;
    calendars?: (tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>;
    deliverApproval?: (delivery: ApprovalDelivery) => void | Promise<void>;
    approvalLink?: (info: {
        token: string;
        decision: 'approved' | 'rejected';
        tenantId: string;
        runId: string;
    }) => string;
    dontStore?: readonly string[] | ((run: {
        tenantId: string;
        workflowId: string;
    }) => readonly string[] | null | undefined);
    audit?: (event: AuditEvent) => void | Promise<void>;
    maxDeliveries?: number;
    clock?: Clock;
    logger?: Logger;
    tracer?: Tracer;
    metrics?: Metrics;
}
```

### Span

*interface*

A span from a `Tracer`: `kw.job` for one job, `kw.step`
for one step attempt inside it, and `kw.run` for a whole run, from when it
started to when it ended, recorded as it ends.

```ts
interface Span {
    setAttribute?(key: string, value: string | number | boolean): void;
    recordError?(error: unknown): void;
    end(): void;
}
```

### StartInfo

*interface*

What `beforeStart` is told about a run about to be queued.

```ts
interface StartInfo {
    tenantId: string;
    workflowId: string;
    mode: RunMode;
    source: StartSource;
    replayOf?: string;
    rerunOf?: RunRecord['rerunOf'];
    errorPathOf?: string;
    parent?: RunRecord['parent'];
    hostRef?: string;
}
```

### StartOptions

*interface*

Options for starting a run: its tenant, mode and idempotency key, and for
test runs, pinned outputs and wait outcomes.

```ts
interface StartOptions {
    tenantId: string;
    source?: StartSource;
    hostRef?: string;
    idempotencyKey?: string;
    mode?: RunMode;
    testMode?: TestMode;
    outcomes?: Record<string, string>;
    pins?: Record<string, unknown>;
    breakpoints?: readonly string[];
    allowedSteps?: readonly string[] | null;
    replayOf?: string;
    errorPathOf?: string;
    parent?: RunRecord['parent'];
    rerunOf?: RunRecord['rerunOf'];
    batchOf?: boolean;
    notBefore?: number;
    preview?: boolean;
    previewIgnored?: boolean;
    subjects?: readonly string[];
}
```

### StartSource

*type*

What started a run (`beforeStart`): a trigger — `manual`, `form`,
`webhook`, `schedule`, `event` (an app event, `emit()`), `email` or
`record` (a polled record change) — or a run already there: a `replay` or
`rerun` of it, its `errorPath` workflow, or a `subworkflow` it calls.

```ts
type StartSource = 'manual' | 'form' | 'webhook' | 'schedule' | 'event' | 'email' | 'record' | 'replay' | 'rerun' | 'errorPath' | 'subworkflow';
```

### systemClock

*const*

The real clock: `Date.now()`.

```ts
const systemClock: Clock;
```

### Tracer

*interface*

An OpenTelemetry-compatible tracer; `otelTracer` in ./ops adapts OpenTelemetry's. Attributes carry IDs, never payloads.

```ts
interface Tracer {
    startSpan(name: string, attributes: Record<string, string | number | boolean>, options?: {
        parent?: Span;
        startTime?: number;
    }): Span;
}
```

## `@kraftwizard/workflow-core/git`

### fromGitFiles

*function*

Definitions from files: each JSON file migrated and validated. Files that
don't parse, or whose definition has errors, come back in `problems` and
aren't returned as definitions.

```ts
function fromGitFiles(files: GitFile[], o?: {
    registry?: StepRegistry;
}): {
    definitions: WorkflowDefinition[];
    problems: Array<{
        path: string;
        issues: Array<Pick<ValidationIssue, 'code' | 'message' | 'nodeId'>>;
    }>;
};
```

### GitAdapter

*interface*

Where definitions are kept in Git. The host implements it over its
own Git hosting; the runtime ships no Git client and calls no service.
`memoryGit()` in `@kraftwizard/workflow-core/testing` is a fake.

```ts
interface GitAdapter {
    read(dir: string): Promise<GitFile[]>;
    commit(files: Array<{
        path: string;
        content: string | null;
    }>, message: string): Promise<{
        id: string;
    }>;
}
```

### GitFile

*interface*

A file in a repository: a path and its text.

```ts
interface GitFile {
    path: string;
    content: string;
}
```

### pullFromGit

*function*

The definitions `dir` holds at the head, checked like `fromGitFiles`.

```ts
function pullFromGit(git: GitAdapter, o?: {
    dir?: string;
    registry?: StepRegistry;
}): Promise<{
    definitions: WorkflowDefinition[];
    problems: Array<{
        path: string;
        issues: Array<Pick<ValidationIssue, "code" | "message" | "nodeId">>;
    }>;
}>;
```

### pushToGit

*function*

Commits the definitions that differ from what `dir` holds, and deletes
files of workflows no longer in the list when `prune` is set. Commits
nothing when nothing changed.

```ts
function pushToGit(git: GitAdapter, definitions: WorkflowDefinition[], o: {
    message: string;
    dir?: string;
    prune?: boolean;
}): Promise<{
    commit: string | null;
    changed: string[];
}>;
```

### stableJson

*function*

JSON with keys in a fixed order and two-space indents, so a diff shows only what changed.

```ts
function stableJson(value: unknown): string;
```

### toGitFiles

*function*

Definitions as files: `<dir>/<id>.json`, stable JSON.

```ts
function toGitFiles(definitions: WorkflowDefinition[], dir?: string): GitFile[];
```

## `@kraftwizard/workflow-core/ops`

### Alert

*interface*

What a channel receives.

```ts
interface Alert {
    id: string;
    rule: AlertRule['kind'];
    tenantId: string;
    workflowId?: string;
    message: string;
    at: string;
    runIds: string[];
    connectionId?: string;
}
```

### AlertChannel

*type*

Where alerts go: the host's email, chat or pager. A channel that throws is logged and the others still get the alert.

```ts
type AlertChannel = (alert: Alert) => void | Promise<void>;
```

### AlertRule

*type*

A rule: what to watch, for which workflow (any without one).

```ts
type AlertRule = {
    kind: 'failedRuns';
    workflowId?: string;
    threshold?: number;
    windowMinutes?: number;
} | {
    kind: 'slowRuns';
    workflowId?: string;
    seconds: number;
} | {
    kind: 'missedSchedules';
    workflowId?: string;
} | {
    kind: 'connectionProblems';
};
```

### AuditFilter

*interface*

What to list. Times are ISO and inclusive.

```ts
interface AuditFilter {
    tenantId?: string;
    actor?: string;
    action?: string | string[];
    targetType?: AuditEvent['target']['type'];
    targetId?: string;
    from?: string;
    to?: string;
}
```

### auditToCsv

*function*

Audit events as CSV, one row each, safe to open in a spreadsheet.

```ts
function auditToCsv(events: AuditEvent[]): string;
```

### awsSecrets

*function*

AWS Secrets Manager: `getSecretValue(secretId)` — wrap the SDK client's
`GetSecretValueCommand` — reading the string, or one key of it as JSON. A
`ResourceNotFoundException` is a missing secret.

```ts
function awsSecrets(o: {
    getSecretValue: (secretId: string) => Promise<{
        SecretString?: string;
    }>;
    secretId: (tenantId: string, name: string) => string;
    jsonKey?: string;
}): SecretResolver;
```

### cachedSecrets

*function*

A resolver that remembers values for `ttlMs` (60 s) and a miss for as long,
so a busy run doesn't call the store for every step. Concurrent lookups of
one secret share a call.

```ts
function cachedSecrets(resolve: SecretResolver, o?: {
    ttlMs?: number;
    now?: () => number;
}): SecretResolver & {
    clear(): void;
};
```

### compareRuns

*function*

What differs between run `a` and run `b`, step by step in `order` (the definition's, when given).

```ts
function compareRuns(a: RunRecord, b: RunRecord, order?: readonly string[]): RunComparison;
```

### datadogSink

*function*

Datadog's logs intake (v2): one log per event, tagged with its type, tenant and workflow.

```ts
function datadogSink(o: {
    apiKey: string;
    site?: string;
    service?: string;
    tags?: string[];
    fetch?: Fetch$1;
} & GuardOptions): LogSink;
```

### forLogs

*function*

An event as it may leave the host: without approval tokens and links.

```ts
function forLogs(e: RunEvent): RunEvent;
```

### httpSink

*function*

Any HTTP intake that takes a JSON array of events.

```ts
function httpSink(o: {
    url: string;
    headers?: Record<string, string>;
    fetch?: Fetch$1;
} & GuardOptions): LogSink;
```

### insights

*function*

Per-workflow numbers for a tenant's runs queued between `from` and `to`. Production runs unless `mode` says otherwise.

```ts
function insights(runtime: {
    list(tenantId: string, filter?: RunFilter, page?: {
        cursor?: string;
        limit?: number;
    }): Promise<{
        items: RunRecord[];
        cursor?: string;
    }>;
}, tenantId: string, o: {
    from: string;
    to: string;
    workflowId?: string;
    bucket?: 'hour' | 'day';
    mode?: RunMode;
}): Promise<Insights>;
```

### Insights

*interface*

What `insights` returns.

```ts
interface Insights {
    from: string;
    to: string;
    bucket: 'hour' | 'day';
    workflows: WorkflowInsight[];
    totals: Omit<WorkflowInsight, 'workflowId' | 'series'>;
}
```

### jsonLogger

*function*

A logger that writes one JSON object per line: `time`, `level`,
`msg`, then the fields — a step's lines carry `tenantId`, `runId`,
`workflowId` and `stepId`, and the runtime's own carry the IDs it has.
`fields` go on every line (a service name, a region). Lines below `level`
are dropped. Writes to `console.log` unless given `write`.

```ts
function jsonLogger(o?: {
    write?: (line: string) => void;
    level?: keyof typeof LEVELS;
    fields?: Record<string, unknown>;
    now?: () => number;
}): Logger;
```

### LogSink

*interface*

Where a batch of events goes. Throw to have the batch retried.

```ts
interface LogSink {
    send(batch: RunEvent[]): Promise<void>;
}
```

### matchesAudit

*function*

Whether an event matches a filter.

```ts
function matchesAudit(e: AuditEvent, f: AuditFilter): boolean;
```

### memoryAuditLog

*function*

Keeps audit events in memory: `sink` is the runtime's `audit` option, `query` pages them newest first.

```ts
function memoryAuditLog(): {
    sink(e: AuditEvent): void;
    query(f?: AuditFilter, page?: {
        cursor?: string;
        limit?: number;
    }): {
        items: AuditEvent[];
        cursor?: string;
    };
    readonly size: number;
};
```

### memoryChannel

*function*

An alert channel that keeps alerts in a list: a fake, for tests and demos.

```ts
function memoryChannel(): AlertChannel & {
    alerts: Alert[];
};
```

### memorySink

*function*

A sink that keeps batches in a list: a fake, for tests and demos.

```ts
function memorySink(): LogSink & {
    batches: RunEvent[][];
};
```

### OtelApi

*interface*

The parts of `@opentelemetry/api` the tracer uses, by shape.

```ts
interface OtelApi {
    trace: {
        getTracer(name: string, version?: string): OtelTracer;
        setSpan(context: unknown, span: OtelSpan): unknown;
    };
    context: {
        active(): unknown;
    };
}
```

### otelTracer

*function*

The runtime's `tracer` on OpenTelemetry: `kw.job` spans with their
step's `kw.step` span inside, and a `kw.run` span for each run, from its
start to its end. Attributes carry IDs, never payloads.

  import * as api from '@opentelemetry/api';
  createRuntime({ …, tracer: otelTracer(api) });

```ts
function otelTracer(api: OtelApi, o?: {
    name?: string;
    version?: string;
}): Tracer;
```

### RunComparison

*interface*

Everything that differs between two runs.

```ts
interface RunComparison {
    input: ValueChange[];
    splits: Array<{
        nodeId: string;
        a?: string;
        b?: string;
    }>;
    onlyA: string[];
    onlyB: string[];
    outputs: Array<{
        nodeId: string;
        changes: ValueChange[];
    }>;
    statuses: Array<{
        nodeId: string;
        a?: string;
        b?: string;
    }>;
    same: boolean;
}
```

### secretManagerCredentials

*function*

A credentials adapter whose secrets come from a secret manager, and connections from wherever you keep them.

```ts
function secretManagerCredentials(o: {
    secret: SecretResolver;
    connection?: (tenantId: string, connectionId: string) => Promise<Connection | undefined>;
} & Pick<CredentialsAdapter, 'refresh' | 'needsReauth'>): CredentialsAdapter;
```

### SecretResolver

*type*

Looks up one secret of one tenant; undefined when there is none.

```ts
type SecretResolver = (tenantId: string, name: string) => Promise<string | undefined>;
```

### splunkSink

*function*

Splunk's HTTP Event Collector: one event per line, with its time in seconds.

```ts
function splunkSink(o: {
    url: string;
    token: string;
    index?: string;
    fetch?: Fetch$1;
} & GuardOptions): LogSink;
```

### streamEvents

*function*

Streams the runtime's events to a sink in batches of `batchSize` (50) or
every `flushMs` (2 s). A batch that fails is retried with backoff; past
`maxBuffered` (10,000) events the oldest are dropped and counted.

Without `tenants` every tenant's events go to the sink. To send a tenant
its own logs — to its own Datadog, say — pass `tenants`: a list of tenant
IDs, or a function that picks them.

```ts
function streamEvents(runtime: {
    on(type: RunEventType | '*', fn: EventListener): () => void;
}, sink: LogSink, o?: {
    batchSize?: number;
    flushMs?: number;
    maxBuffered?: number;
    types?: RunEventType[];
    tenants?: readonly string[] | ((tenantId: string) => boolean);
    logger?: Logger;
}): {
    flush(): Promise<void>;
    stop(): Promise<void>;
    readonly dropped: number;
};
```

### vaultSecrets

*function*

HashiCorp Vault's KV version 2 engine: `GET <address>/v1/<mount>/data/<path>`
with the token, reading `field` (default `value`) of the secret's data. A
404 is a missing secret; other failures throw, and the step retries.

```ts
function vaultSecrets(o: {
    address: string;
    token: string | (() => Promise<string>);
    mount?: string;
    path: (tenantId: string, name: string) => string;
    field?: string;
    namespace?: string;
    fetch?: Fetch;
} & GuardOptions): SecretResolver;
```

### watchAlerts

*function*

Watches the runtime's events for the rules — the same for every tenant, or
per tenant — and sends each alert to every channel. The same rule for the
same workflow alerts at most once per `cooldownMinutes` (15). Returns a
function that stops watching.

```ts
function watchAlerts(runtime: {
    on(type: RunEventType | '*', fn: EventListener): () => void;
}, o: {
    rules: AlertRule[] | ((tenantId: string) => AlertRule[]);
    channels: AlertChannel[];
    cooldownMinutes?: number;
    now?: () => number;
    logger?: Logger;
}): () => void;
```

### WorkflowInsight

*interface*

One workflow's numbers over the period, and its volume per bucket.

```ts
interface WorkflowInsight {
    workflowId: string;
    runs: number;
    succeeded: number;
    failed: number;
    other: number;
    successRate: number | null;
    durationMs: {
        p50: number;
        p95: number;
        avg: number;
    } | null;
    series: Array<{
        at: string;
        runs: number;
        failed: number;
    }>;
}
```

## `@kraftwizard/workflow-core/mcp`

### createMcpServer

*function*

An MCP server for the tenant's chosen workflows. Each becomes a
tool whose arguments are its Manual start's inputs; calling it starts a run
of the active version and answers with the run's result, or with its ID if
it takes longer than `waitSeconds`. Serve `handle` over any transport, or
`fetch` as the Streamable HTTP endpoint behind your own authentication.

```ts
function createMcpServer(o: McpServerOptions): {
    handle: (message: unknown, context: McpRequestContext) => Promise<JsonRpcResponse | null>;
    fetch: (request: Request, context: McpRequestContext) => Promise<Response>;
};
```

### ExposedWorkflow

*interface*

A workflow the host lets agents call, with the name and description they see.

```ts
interface ExposedWorkflow {
    workflowId: string;
    name?: string;
    description?: string;
}
```

### JsonRpcRequest

*interface*

A JSON-RPC 2.0 request or notification (no `id`).

```ts
interface JsonRpcRequest {
    jsonrpc: '2.0';
    id?: string | number | null;
    method: string;
    params?: Record<string, unknown>;
}
```

### JsonRpcResponse

*interface*

A JSON-RPC 2.0 response.

```ts
interface JsonRpcResponse {
    jsonrpc: '2.0';
    id: string | number | null;
    result?: unknown;
    error?: {
        code: number;
        message: string;
        data?: unknown;
    };
}
```

### MCP_PROTOCOL_VERSION

*const*

The MCP revision both sides speak.

```ts
const MCP_PROTOCOL_VERSION = "2025-06-18";
```

### mcpCall

*function*

The handler for `mcp.call`: calls a tool on the MCP server of the
step's connection — `data.url` for its endpoint, `auth` for its token, and
an optional `data.tools` list as an allowlist — and returns the tool's
content as the step's output. A tool that reports an error fails the step.

```ts
function mcpCall(o?: HttpOptions): StepHandler;
```

### McpRequestContext

*interface*

The caller of a request: the tenant whose workflows it may use. Authenticating it is the host's job.

```ts
interface McpRequestContext {
    tenantId: string;
}
```

### McpServerOptions

*interface*

What `createMcpServer` needs: the runtime and storage, and which workflows each tenant exposes.

```ts
interface McpServerOptions {
    runtime: Pick<Runtime, 'startDetailed'> & Partial<Pick<Runtime, 'inbound'>>;
    storage: StorageAdapter;
    tools(tenantId: string): readonly ExposedWorkflow[] | Promise<readonly ExposedWorkflow[]>;
    waitSeconds?: number;
    pollMs?: number;
    serverInfo?: {
        name: string;
        version: string;
    };
    allowedOrigins?: readonly string[] | ((origin: string) => boolean);
}
```

### McpTool

*interface*

A tool, as `tools/list` describes it.

```ts
interface McpTool {
    name: string;
    description?: string;
    inputSchema: Record<string, unknown>;
}
```

### McpToolResult

*interface*

A tool call's result: content blocks, and the same data structured.

```ts
interface McpToolResult {
    content: Array<{
        type: string;
        text?: string;
        [key: string]: unknown;
    }>;
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
}
```

## `@kraftwizard/workflow-core/partners`

### describePartnerConformance

*function*

What every partner adapter must do, so a workflow behaves the same on any
partner: a retried call with the same key does the work once, rows number
up, tasks keep their due date, and polling returns each change once, in
order, from its cursor.

```ts
function describePartnerConformance(name: string, create: () => Promise<PartnerUnderTest> | PartnerUnderTest, t: PartnerConformanceTest): void;
```

### httpPartner

*function*

A partner over HTTP. Each operation is a POST of JSON to `baseUrl` +
`/records`, `/rows`, `/tasks`, `/changes` or `/lists` (a picker's choices,
answered `{ items: [{ value, label }] }`), with the tenant in
`x-kw-tenant`, the step's key in `idempotency-key` (the same on every retry)
and the tenant's token as a bearer token. 429 and 5xx are retried; 401 and
403 fail with `partner.auth`; an answer that isn't the shape asked for fails
with `partner.response`.

```ts
function httpPartner(o: HttpPartnerOptions): PartnerAdapter;
```

### HttpPartnerOptions

*interface*

Where `httpPartner` finds the contract, and the token for each tenant.

```ts
interface HttpPartnerOptions extends HttpOptions {
    baseUrl: string;
    token?: (tenantId: string) => string | Promise<string>;
}
```

### PartnerAdapter

*interface*

The connector partner: CRM records, spreadsheet rows, tasks and
changed records go through one adapter, so the partner — chosen by a spike
still to come — can change without touching a workflow.

```ts
interface PartnerAdapter {
    createRecord(input: {
        tenantId: string;
        connectionId: string;
        object: string;
        pipeline?: string;
        stage?: string;
        title: string;
        owner?: string;
        fields: Record<string, string>;
        idempotencyKey: string;
    }): Promise<{
        id: string;
        url?: string;
        record?: Record<string, unknown>;
    }>;
    appendRow(input: {
        tenantId: string;
        connectionId: string;
        spreadsheet: string;
        sheet: string;
        values: string[];
        idempotencyKey: string;
    }): Promise<{
        row: number;
        range?: string;
        values: unknown[];
    }>;
    createTask(input: {
        tenantId: string;
        connectionId: string;
        title: string;
        assignee?: string;
        due?: string;
        notes?: string;
        idempotencyKey: string;
    }): Promise<{
        id: string;
        url?: string;
        due?: string | null;
    }>;
    poll(input: {
        tenantId: string;
        connectionId: string;
        source: string;
        event: 'created' | 'updated' | 'deleted';
        cursor?: string;
    }): Promise<{
        records: Array<{
            key: string;
            record: Record<string, unknown>;
            previous?: Record<string, unknown>;
        }>;
        cursor: string;
    }>;
    list?(input: {
        tenantId: string;
        connectionId: string;
        list: PartnerList;
        pipeline?: string;
        query?: string;
    }): Promise<PartnerOption[]>;
}
```

### PartnerConformanceTest

*interface*

The test functions of vitest, jest or node:test-with-expect.

```ts
interface PartnerConformanceTest {
    describe(name: string, fn: () => void): void;
    it(name: string, fn: () => Promise<void>): void;
    expect(value: unknown): Matchers;
}
```

### PartnerUnderTest

*interface*

A partner under test, with a way to make a change the Record changed
trigger should see, as the partner's own system would.

```ts
interface PartnerUnderTest {
    partner: PartnerAdapter;
    change(c: {
        connectionId: string;
        source: string;
        event: 'created' | 'updated' | 'deleted';
        key: string;
        record: Record<string, unknown>;
    }): Promise<void> | void;
}
```

### routedPartner

*function*

One adapter over several partners: each call goes to the partner holding
the step's connection. A connection no partner holds fails the step, so it
never runs against the wrong one.

```ts
function routedPartner(o: RoutedPartnerOptions): PartnerAdapter;
```

### RoutedPartnerOptions

*interface*

The partners `routedPartner` chooses among, and which holds each connection.

```ts
interface RoutedPartnerOptions {
    partners: Record<string, PartnerAdapter>;
    partnerOf(tenantId: string, connectionId: string): string | undefined | Promise<string | undefined>;
}
```

## `@kraftwizard/workflow-core/sandbox`

### CODE_STEP

*const*

Run code: a short JavaScript function the workflow's author writes,
run by the `./sandbox` entry in a separate process, inside a WebAssembly
interpreter with no network, files, timers or host objects. Not a built-in:
a host that runs the sandbox registers it (`createStepRegistry([CODE_STEP])`),
and a definition with it requires the `customCode` feature. Its own module,
so neither the editor nor the sandbox loads the built-in manifests for it.

```ts
const CODE_STEP: StepManifest;
```

### CodeSandbox

*type*

A `createCodeSandbox` sandbox, as `createCodeSandbox` returns it.

```ts
type CodeSandbox = ReturnType<typeof createCodeSandbox>;
```

### codeStep

*function*

The handler for `code.run`. Off for every tenant until
`enabledFor` says otherwise. The code is the step's own text, never
rendered: `{{ }}` in it stays as written. The input's `{{ }}` values are
JSON-encoded, as an HTTP body's are. A failure in the code fails the step;
running it again gives the same answer, so it isn't retried.

```ts
function codeStep(sandbox: CodeSandbox, o?: CodeStepOptions): StepHandler;
```

### CodeStepOptions

*interface*

Which tenants may run custom code.

```ts
interface CodeStepOptions {
    enabledFor?: (tenantId: string) => boolean | Promise<boolean>;
}
```

### createCodeSandbox

*function*

A sandbox for author-written code. `run(code, input)` runs `code` as the
body of `async function (input) { … }` — so `await` works at its top level —
and resolves with what it returned.

```ts
function createCodeSandbox(o?: SandboxOptions): {
    run: (code: string, input: unknown, limits?: {
        timeoutMs?: number;
    }) => Promise<SandboxResult>;
};
```

### nodeHasPermissionModel

*function*

Whether this Node has the stable permission model the child runs under:
`--permission` and `--allow-fs-read` arrived in 22.13.0 and 23.5.0.

```ts
function nodeHasPermissionModel(version?: string): boolean;
```

### SandboxOptions

*interface*

Limits for every run; a step's own time limit can only be lower.

```ts
interface SandboxOptions {
    memoryMb?: number;
    maxTimeoutMs?: number;
    maxBytes?: number;
    concurrency?: number;
    runner?: string;
    nodeFlags?: string[];
}
```

### SandboxOutcome

*type*

What the code did: returned a result, as JSON text, or failed.

```ts
type SandboxOutcome = {
    ok: true;
    value: string;
} | {
    ok: false;
    error: {
        name: string;
        message: string;
    };
};
```

### SandboxResult

*type*

One run's outcome and how long it took, in ms.

```ts
type SandboxResult = SandboxOutcome & {
    ms: number;
};
```

## `@kraftwizard/workflow-core/steps`

### aiClassify

*function*

The handler for `ai.classify`: a label from the given list, or a
score from 0 to 100, with one sentence of reasoning.

```ts
function aiClassify(o?: HttpOptions): StepHandler;
```

### aiExtract

*function*

The handler for `ai.extract`: the listed fields from the input, each
checked against its type and `null` when it isn't found.

```ts
function aiExtract(o?: HttpOptions): StepHandler;
```

### aiSummarize

*function*

The handler for `ai.summarize`: a one-sentence, one-paragraph or
bullet-point summary of the input.

```ts
function aiSummarize(o?: HttpOptions): StepHandler;
```

### applyAuth

*function*

Adds a connection's credentials to a request: an `Authorization` header, or
an API key in a header or the query string.

```ts
function applyAuth(conn: Connection, url: URL, headers: Headers): void;
```

### BuiltInHandlerOptions

*interface*

Options for `builtInHandlers`: the HTTP options every outbound step
shares, and the host's mail transport and connector partner.

```ts
interface BuiltInHandlerOptions extends HttpOptions {
    mail?: MailTransport;
    partner?: PartnerAdapter;
}
```

### builtInHandlers

*function*

Handlers for every built-in step that calls something outside the runtime.

```ts
function builtInHandlers(o?: BuiltInHandlerOptions): Record<string, StepHandler>;
```

### ConnectionTestResult

*interface*

What a connection test found: whether it works, and a message to show.

```ts
interface ConnectionTestResult {
    ok: boolean;
    status?: number;
    needsReauth?: boolean;
    message: string;
}
```

### emailSend

*function*

The handler for `email.send`: renders the message, escaping values
in its HTML body, and sends it through the host's transport. Recipients
take one address per template value, and the subject, reply-to and
sender's name never hold a line break. `bcc` and `fromName` are
read when the host's registry adds them to the step.

```ts
function emailSend(transport: MailTransport): StepHandler;
```

### escapeHtml

*const*

Escapes `&`, `<`, `>`, `"` and `'` for HTML.

```ts
const escapeHtml: (s: string) => string;
```

### FakePartner

*class*

An in-memory partner for tests and demos.

```ts
class FakePartner implements PartnerAdapter {
    records: Array<Record<string, unknown>>;
    rows: Record<string, unknown[][]>;
    tasks: Array<Record<string, unknown>>;
    changes: Array<{
        source: string;
        event: string;
        key: string;
        record: Record<string, unknown>;
    }>;
    private seen;
    private once;
    createRecord(i: Parameters<PartnerAdapter['createRecord']>[0]): Promise<{
        id: string;
        url: string;
        record: {
            id: string;
            object: string;
            title: string;
            stage: string | undefined;
            pipeline: string | undefined;
            owner: string | undefined;
        };
    }>;
    appendRow(i: Parameters<PartnerAdapter['appendRow']>[0]): Promise<{
        row: number;
        range: string;
        values: string[];
    }>;
    createTask(i: Parameters<PartnerAdapter['createTask']>[0]): Promise<{
        id: string;
        url: string;
        due: string | null;
    }>;
    poll(i: Parameters<PartnerAdapter['poll']>[0]): Promise<{
        records: {
            key: string;
            record: Record<string, unknown>;
        }[];
        cursor: string;
    }>;
    lists: {
        pipelines: PartnerOption[];
        stages: Record<string, PartnerOption[]>;
        files: PartnerOption[];
        sources: PartnerOption[];
    };
    list(i: Parameters<NonNullable<PartnerAdapter['list']>>[0]): Promise<PartnerOption[]>;
}
```

### FetchLike

*type*

A `fetch`-shaped function, so a host or test can supply its own.

```ts
type FetchLike = (url: string, init: RequestInit) => Promise<Response>;
```

### guardedFetch

*function*

Fetch with each redirect checked by the guard.

```ts
function guardedFetch(url: URL, init: RequestInit, o: HttpOptions): Promise<Response>;
```

### GuardOptions

*interface*

Options for the outbound request guard: a DNS resolver, and hosts
to allow or block on top of the defaults.

```ts
interface GuardOptions {
    resolveHost?: (host: string) => Promise<string[]>;
    allowHost?: (host: string) => boolean;
    blockHost?: (host: string) => boolean;
    httpsOnly?: boolean;
}
```

### guardUrl

*function*

Throws unless `url` is http(s) to a host a step may call.

```ts
function guardUrl(url: URL, o?: GuardOptions): Promise<void>;
```

### HttpOptions

*interface*

Options for the steps that make HTTP calls: the request guard, the
`fetch` to use, and response and redirect limits.

```ts
interface HttpOptions extends GuardOptions {
    fetch?: FetchLike;
    maxResponseBytes?: number;
    maxRedirects?: number;
}
```

### httpRequest

*function*

The handler for `http.request`: renders the URL, headers and body
with each value encoded for where it lands, then makes the guarded call.

```ts
function httpRequest(o?: HttpOptions): StepHandler;
```

### isPrivateAddress

*function*

Whether an IP address is one a step must not call by default.

```ts
function isPrivateAddress(address: string): boolean;
```

### jsonBody

*function*

A JSON body. When the template is JSON already, each string in it is a
template — a lone `{{ }}` keeps its type — so values can never add or
change fields. Otherwise every inserted value is JSON-encoded.

```ts
function jsonBody(ctx: StepContext, raw: string): string;
```

### MailMessage

*interface*

An email for the host's `MailTransport` to send, with a plain-text and an HTML body.

```ts
interface MailMessage {
    to: string[];
    cc: string[];
    bcc?: string[];
    replyTo?: string;
    fromName?: string;
    subject: string;
    text: string;
    html: string;
    idempotencyKey: string;
}
```

### MailTransport

*interface*

The host's mail transport.

```ts
interface MailTransport {
    send(message: MailMessage, context: {
        tenantId: string;
        runId: string;
    }): Promise<{
        messageId: string;
        accepted?: string[];
        rejected?: string[];
    }>;
}
```

### PartnerAdapter

*interface*

The connector partner: CRM records, spreadsheet rows, tasks and
changed records go through one adapter, so the partner — chosen by a spike
still to come — can change without touching a workflow.

```ts
interface PartnerAdapter {
    createRecord(input: {
        tenantId: string;
        connectionId: string;
        object: string;
        pipeline?: string;
        stage?: string;
        title: string;
        owner?: string;
        fields: Record<string, string>;
        idempotencyKey: string;
    }): Promise<{
        id: string;
        url?: string;
        record?: Record<string, unknown>;
    }>;
    appendRow(input: {
        tenantId: string;
        connectionId: string;
        spreadsheet: string;
        sheet: string;
        values: string[];
        idempotencyKey: string;
    }): Promise<{
        row: number;
        range?: string;
        values: unknown[];
    }>;
    createTask(input: {
        tenantId: string;
        connectionId: string;
        title: string;
        assignee?: string;
        due?: string;
        notes?: string;
        idempotencyKey: string;
    }): Promise<{
        id: string;
        url?: string;
        due?: string | null;
    }>;
    poll(input: {
        tenantId: string;
        connectionId: string;
        source: string;
        event: 'created' | 'updated' | 'deleted';
        cursor?: string;
    }): Promise<{
        records: Array<{
            key: string;
            record: Record<string, unknown>;
            previous?: Record<string, unknown>;
        }>;
        cursor: string;
    }>;
    list?(input: {
        tenantId: string;
        connectionId: string;
        list: PartnerList;
        pipeline?: string;
        query?: string;
    }): Promise<PartnerOption[]>;
}
```

### partnerHandlers

*function*

Handlers for the CRM, spreadsheet and task steps, through the connector partner.

```ts
function partnerHandlers(partner: PartnerAdapter): Record<string, StepHandler>;
```

### PartnerList

*type*

What a partner's `list` can list: the partner steps' pickers, as their data sources name them without `partner.`.

```ts
type PartnerList = 'crm.pipelines' | 'crm.stages' | 'sheets.files' | 'sources';
```

### PartnerOption

*interface*

One choice in a partner step's picker.

```ts
interface PartnerOption {
    value: string;
    label: string;
}
```

### partnerOptions

*function*

Answers an editor data source a partner step's picker asks for —
`partner.crm.pipelines`, `partner.crm.stages`, `partner.sheets.files` or
`partner.sources` — from the partner's `list`. Stages are
the step's pipeline's. Nothing for another source, a step with no
connection yet, or a partner without `list`.

```ts
function partnerOptions(partner: PartnerAdapter, o: {
    tenantId: string;
    source: string;
    connection?: string;
    settings?: Record<string, unknown>;
    query?: string;
}): Promise<PartnerOption[]>;
```

### pinnedFetch

*function*

A `fetch` that connects only to addresses the guard allows; redirects come back as responses.

```ts
function pinnedFetch(o: GuardOptions): FetchLike;
```

### pollRecordTrigger

*function*

The Record changed trigger: asks the partner for records changed
since `cursor` and starts one run per record — never two for the same
record change, however often it is polled. Call it on your own schedule
and keep the cursor it returns; `started` lists only new runs.

```ts
function pollRecordTrigger(runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'>, partner: PartnerAdapter, o: {
    tenantId: string;
    definition: unknown;
    cursor?: string;
    start?: Omit<StartOptions, 'tenantId' | 'idempotencyKey'>;
}): Promise<{
    started: RunRecord[];
    cursor: string;
}>;
```

### retryAfterMs

*function*

`Retry-After`, in ms: seconds or an HTTP date.

```ts
function retryAfterMs(header: string | null, now?: number): number | undefined;
```

### slackMessage

*function*

The handler for `slack.message`: posts to a channel with the step's
Slack connection, and flags the connection when Slack refuses it.

```ts
function slackMessage(o?: HttpOptions): StepHandler;
```

### testConnection

*function*

Tests a connection with its type's test call. A type without one can't be
tested here; the answer says so. Never throws for a failed check.

```ts
function testConnection(manifest: ConnectionManifest, connection: Connection, o?: HttpOptions): Promise<ConnectionTestResult>;
```

## `@kraftwizard/workflow-core/postgres`

### migrate

*function*

Creates the schema, tables and indexes, or brings an older schema up to
date. Safe to run on every start: when the schema is current it only
reads its version, so it takes no lock that would hold up the runs and jobs
tables. An upgrade waits at most `lockTimeoutMs` (default 10 s) for a lock
and fails rather than queue every reader behind it; indexes on tables in
use are built `CONCURRENTLY`, outside the transaction.

```ts
function migrate(pool: PgPool, options?: MigrateOptions): Promise<void>;
```

### MigrateOptions

*interface*

Options for `migrate`.

```ts
interface MigrateOptions {
    schema?: string;
    lockTimeoutMs?: number;
    rowLevelSecurity?: boolean;
    systemRole?: string;
}
```

### PgClient

*interface*

A pooled connection, given back with `release`.

```ts
interface PgClient extends PgQueryable {
    release(err?: Error | boolean): void;
}
```

### PgPool

*interface*

A `pg.Pool`, typed by shape. Without `connect`, transactions run on the
object itself, so it must then be one dedicated connection.

```ts
interface PgPool extends PgQueryable {
    connect?(): Promise<PgClient>;
}
```

### PgQueryable

*interface*

What the adapters need of a connection: `pg`'s `query(text, values)`.

```ts
interface PgQueryable {
    query(text: string, values?: unknown[]): Promise<PgResult>;
}
```

### PgResult

*interface*

What the adapters read of a `pg` query result: its rows and row count.

```ts
interface PgResult {
    rows: unknown[];
    rowCount: number | null;
}
```

### PostgresAdapterOptions

*interface*

Options for `postgresStorage` and `postgresQueue`: the clock,
and the schema holding the tables.

```ts
interface PostgresAdapterOptions {
    clock?: Clock;
    schema?: string;
    rowLevelSecurity?: boolean;
}
```

### postgresAdapters

*function*

Storage and a queue on one Postgres database, linked so that a save and
the jobs it queues commit together (the outbox). Pass both to
`createRuntime`. Run `migrate` first.

```ts
function postgresAdapters(pool: PgPool, options?: PostgresStorageOptions): {
    storage: StorageAdapter;
    queue: QueueAdapter;
};
```

### postgresInboundLimiter

*function*

Inbound rate limits shared by every instance: one-minute windows
counted in Postgres. Pass it as the runtime's `inboundLimit`.

```ts
function postgresInboundLimiter(pool: PgPool, options: PostgresAdapterOptions & {
    perMinute: PerMinute;
}): InboundLimit;
```

### postgresQueue

*function*

A fair queue on Postgres. Run `migrate` first.

```ts
function postgresQueue(pool: PgPool, options?: PostgresAdapterOptions): QueueAdapter;
```

### postgresStorage

*function*

Storage on Postgres. Run `migrate` first. With `queue` —
a `postgresQueue` on the same schema — saves queue their jobs in
their own transaction; `postgresAdapters` builds both so.

```ts
function postgresStorage(pool: PgPool, options?: PostgresStorageOptions & {
    queue?: QueueAdapter;
}): StorageAdapter;
```

### PostgresStorageOptions

*interface*

Options for `postgresStorage` and `postgresAdapters`: the adapters' own, and a host's write with each run created.

```ts
interface PostgresStorageOptions extends PostgresAdapterOptions {
    onCreateRun?: CreateRunHook<PgQueryable>;
}
```

### SCHEMA_SQL

*function*

The tables and indexes of the current version, idempotent: what
`migrate` runs on an empty schema. Queue tables are small and kept
apart from run history and the event log; hot tables are keyed by
bigint sequences or time-ordered IDs, never random UUIDs.

```ts
function SCHEMA_SQL(schema?: string): string;
```

## `@kraftwizard/workflow-core/webhooks`

### ExpressLikeRequest

*interface*

The parts of an Express (or Node `http`) request the adapter reads.

```ts
interface ExpressLikeRequest {
    method?: string;
    headers: NodeHeaders;
    query?: unknown;
    body?: unknown;
    rawBody?: unknown;
}
```

### ExpressLikeResponse

*interface*

The parts of an Express response the adapter writes.

```ts
interface ExpressLikeResponse {
    status(code: number): unknown;
    setHeader(name: string, value: string): unknown;
    json(body: unknown): unknown;
}
```

### expressWebhook

*function*

Express middleware for the route `route` finds. Mount it after `express.raw({ type: '*\/*' })`.

```ts
function expressWebhook<R extends ExpressLikeRequest>(handle: WebhookHandle, route: Router<R>): (req: R, res: ExpressLikeResponse, next?: (err?: unknown) => void) => Promise<void>;
```

### FastifyLikeReply

*interface*

The parts of a Fastify reply the adapter writes.

```ts
interface FastifyLikeReply {
    code(statusCode: number): unknown;
    header(name: string, value: string): unknown;
    send(payload: unknown): unknown;
}
```

### FastifyLikeRequest

*interface*

The parts of a Fastify request the adapter reads.

```ts
interface FastifyLikeRequest {
    method: string;
    headers: NodeHeaders;
    query?: unknown;
    body?: unknown;
    rawBody?: unknown;
}
```

### fastifyWebhook

*function*

A Fastify route handler for the route `route` finds.

```ts
function fastifyWebhook<R extends FastifyLikeRequest>(handle: WebhookHandle, route: Router<R>): (req: R, reply: FastifyLikeReply) => Promise<unknown>;
```

### fetchWebhook

*function*

A Fetch handler: `(request) => Response`, for the route `route` finds.

```ts
function fetchWebhook(handle: WebhookHandle, route: Router<Request>): (request: Request) => Promise<Response>;
```

### fromExpressRequest

*function*

An Express request as the handler's request; null when its body isn't raw.

```ts
function fromExpressRequest(req: ExpressLikeRequest, route: WebhookRoute): WebhookRequest | null;
```

### fromFastifyRequest

*function*

A Fastify request as the handler's request; null when its body isn't raw.

```ts
function fromFastifyRequest(req: FastifyLikeRequest, route: WebhookRoute): WebhookRequest | null;
```

### fromFetchRequest

*function*

A Fetch `Request` (Next.js route handlers, Hono, Bun, Deno, Workers) as the handler's request.

```ts
function fromFetchRequest(request: Request, route: WebhookRoute): Promise<WebhookRequest>;
```

### sendExpress

*function*

Writes the handler's answer to an Express response.

```ts
function sendExpress(res: ExpressLikeResponse, answer: WebhookResponse): void;
```

### sendFastify

*function*

Writes the handler's answer to a Fastify reply.

```ts
function sendFastify(reply: FastifyLikeReply, answer: WebhookResponse): unknown;
```

### toFetchResponse

*function*

The handler's answer as a Fetch `Response`, as JSON.

```ts
function toFetchResponse(res: WebhookResponse): Response;
```

### WebhookHandle

*type*

What `createWebhookHandler` returns.

```ts
type WebhookHandle = (req: WebhookRequest) => Promise<WebhookResponse>;
```

### WebhookRoute

*interface*

The tenant and workflow a delivery is for, as the host's route says.

```ts
interface WebhookRoute {
    tenantId: string;
    workflowId: string;
}
```

## `@kraftwizard/workflow-core/testing`

### AdapterPair

*interface*

A storage and queue pair, as a runtime uses them.

```ts
interface AdapterPair {
    storage: StorageAdapter;
    queue: QueueAdapter;
}
```

### ConformanceTest

*interface*

The test functions of vitest, jest or node:test-with-expect.

```ts
interface ConformanceTest {
    describe(name: string, fn: () => void): void;
    it(name: string, fn: () => Promise<void>): void;
    expect(value: unknown): Matchers;
}
```

### createTestRuntime

*function*

A runtime on in-memory adapters and a fake clock. `settle()` runs every
due job, then jumps the clock to the next delayed one, until nothing is
left within `horizonMs` — so waits and retries take no real time.

```ts
function createTestRuntime(o?: TestRuntimeOptions): {
    runtime: {
        start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>;
        startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{
            run: RunRecord;
            created: boolean;
        }>;
        test: (definition: unknown, input: unknown, o: Omit<StartOptions, "mode"> & {
            onEvent?: EventListener;
        }) => Promise<RunRecord>;
        continueTest: (tenantId: string, runId: string, o?: {
            stop?: boolean;
            onEvent?: EventListener;
        }) => Promise<RunRecord>;
        runTestCases: (definition: unknown, o: {
            tenantId: string;
            testMode?: TestMode;
            cases?: TestCase[];
        }) => Promise<TestCaseResult[]>;
        inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{
            nodeId: string;
            change: "removed" | "changed";
            runs: number;
            versions: Array<number | null>;
        }>>;
        get: (tenantId: string, runId: string) => Promise<RunRecord | null>;
        list: (tenantId: string, filter?: RunFilter, page?: {
            cursor?: string;
            limit?: number;
        }) => Promise<Page<RunRecord>>;
        events: (tenantId: string, runId: string) => Promise<RunEvent[]>;
        cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
        pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
        resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
        resumeHeld: (tenantId: string, o?: {
            workflowId?: string;
            by?: string | Actor;
        }) => Promise<number>;
        retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
        replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>;
        rerun: (tenantId: string, runId: string, o?: {
            definition?: unknown;
            by?: string | Actor;
        }) => Promise<RunRecord>;
        migrateRuns: (tenantId: string, o: {
            workflowId: string;
            to: unknown;
            mapping?: Record<string, string>;
            runIds?: readonly string[];
            by?: string | Actor;
        }) => Promise<{
            migrated: string[];
            skipped: Array<{
                runId: string;
                reason: string;
            }>;
        }>;
        resumeWait: (token: string, payload?: {
            decision?: "approved" | "rejected";
            by?: string;
            comment?: string;
            values?: Record<string, unknown>;
            [key: string]: unknown;
        }) => Promise<RunRecord>;
        decide: (tenantId: string, runId: string, decision: "approved" | "rejected", byOrOptions?: string | Actor | {
            by?: string | Actor;
            comment?: string;
            values?: Record<string, unknown>;
            nodeId?: string;
            override?: boolean;
        }, commentArg?: string) => Promise<RunRecord>;
        skip: (tenantId: string, runId: string, o: {
            output: unknown;
            port?: string;
            by?: string | Actor;
        }) => Promise<RunRecord>;
        exportRun: (tenantId: string, runId: string, o?: {
            sensitive?: readonly string[];
        }) => Promise<RunExport>;
        emit: (type: string, payload: Record<string, unknown>, o: {
            tenantId: string;
            idempotencyKey?: string;
        }) => Promise<{
            started: RunRecord[];
            resumed: string[];
        }>;
        activate: (input: unknown, o: {
            tenantId: string;
            missed?: "once" | "all" | "skip";
            by?: string | Actor;
        }) => Promise<Activation>;
        deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>;
        runSchedules: (o?: {
            batch?: number;
            concurrency?: number;
            maxBatches?: number;
        }) => Promise<number>;
        sweep: (o?: {
            quietMs?: number;
            limit?: number;
        }) => Promise<number>;
        prune: (o?: {
            batch?: number;
            maxBatches?: number;
        }) => Promise<{
            counters: number;
            claims: number;
            blobs: number;
        }>;
        pruneRuns: (o: {
            olderThan: number | string | Date | ((tenantId: string) => number | null | undefined);
            tenantId?: string | readonly string[];
            batch?: number;
            by?: string | Actor;
        }) => Promise<number>;
        observe: (o?: {
            limit?: number;
        }) => Promise<void>;
        drain: (o?: {
            maxJobs?: number;
            schedules?: boolean;
            pool?: string;
        }) => Promise<number>;
        work: (o?: {
            concurrency?: number;
            pollMs?: number;
            leaseMs?: number;
            scheduleEveryMs?: number;
            sweepEveryMs?: number;
            metricsEveryMs?: number;
            pruneEveryMs?: number;
            pool?: string;
        }) => {
            stop(so?: {
                deadlineMs?: number;
            }): Promise<void>;
            readonly inflight: number;
        };
        usage: (tenantId: string, o?: {
            from?: string;
            to?: string;
        }) => Promise<{
            production: number;
            test: number;
            replays: number;
        }>;
        health: () => Promise<{
            ok: boolean;
            queue: {
                due: number;
                delayed: number;
                leased: number;
                oldestDueMs: number | null;
                expiredLeases: number;
            };
            warnings: {
                code: "sweep.stale" | "sweep.unsupported";
                message: string;
            }[];
        }>;
        liveness: () => {
            ok: boolean;
            workers: number;
            stalledMs: number;
        };
        readiness: (o?: {
            timeoutMs?: number;
        }) => Promise<{
            ok: boolean;
            checks: Record<"storage" | "queue", {
                ok: boolean;
                ms: number;
                error?: string;
            }>;
        }>;
        inbound: (r: InboundRequest) => Promise<void>;
        webhooks: (o?: Omit<WebhookHandlerOptions, "runtime" | "storage">) => (req: WebhookRequest) => Promise<WebhookResponse>;
        deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>;
        eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>;
        exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>;
        deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>;
        on: (type: RunEventType | "*", fn: EventListener) => () => void;
        registry: StepRegistry;
    };
    clock: FakeClock;
    storage: MemoryStorage;
    queue: MemoryQueue;
    approvals: ApprovalDelivery[];
    tokenFor(nodeId: string, approver?: string): string;
    settle(horizonMs?: number): Promise<void>;
};
```

### describeCreateRunConformance

*function*

Registers the conformance tests for a storage adapter's `onCreateRun`: a
host's own write, such as metering, in the step that creates each run.
`create` builds the pair with the hook it's given. It's called once per run
created, with its `hostRef` and `run.queued`, never for a repeated
delivery, and a hook that throws leaves no run and no job behind.

```ts
function describeCreateRunConformance(name: string, create: (clock: Clock, onCreateRun: CreateRunHook<unknown>) => Promise<AdapterPair> | AdapterPair, t: ConformanceTest): void;
```

### describeDurabilityConformance

*function*

Registers the durability conformance tests for a storage
and queue pair: what the runtime on them does when a save, an enqueue, an
ack or a lease fails, or a step's output can't be stored. A pair with an
outbox (`storage.outbox === queue`) never strands a run; one without must
let `runtime.sweep()` find it again, or those cases are skipped — the
weaker guarantee documented in the embedding guide.

```ts
function describeDurabilityConformance(name: string, create: (clock: Clock) => Promise<AdapterPair> | AdapterPair, t: ConformanceTest): void;
```

### describeQueueConformance

*function*

Registers the queue conformance tests for an adapter, built fresh
for each test with the clock it must use.

```ts
function describeQueueConformance(name: string, create: (clock: Clock) => Promise<QueueAdapter> | QueueAdapter, t: ConformanceTest): void;
```

### describeStorageConformance

*function*

Registers the storage conformance tests for an adapter, built fresh
for each test with the clock it must use.

```ts
function describeStorageConformance(name: string, create: (clock: Clock) => Promise<StorageAdapter> | StorageAdapter, t: ConformanceTest): void;
```

### FakeClock

*class*

A clock you move by hand.

```ts
class FakeClock implements Clock {
    private t;
    constructor(start?: Date | string | number);
    now(): number;
    advance(ms: number): void;
    set(to: Date | string | number): void;
}
```

### fakeCredentials

*function*

Credentials from plain objects: `{ secrets: { tenantA: { KEY: 'x' } }, connections: { tenantA: [...] } }`.

```ts
function fakeCredentials(data: {
    secrets?: Record<string, Record<string, string>>;
    connections?: Record<string, Connection[]>;
    refresh?: (tenantId: string, connectionId: string) => Connection | Promise<Connection>;
}): CredentialsAdapter & {
    reauth: Array<{
        tenantId: string;
        connectionId: string;
        reason: string;
    }>;
    refreshes: number;
};
```

### memoryGit

*function*

A Git repository in memory: the fake behind `GitAdapter`, for
tests and demos. `log` lists its commits, newest last.

```ts
function memoryGit(): GitAdapter & {
    log: Array<{
        id: string;
        message: string;
        files: string[];
    }>;
    files: Map<string, string>;
};
```

### TestRuntimeOptions

*interface*

Options for `createTestRuntime`: any runtime option, with a
`FakeClock` in place of the clock.

```ts
interface TestRuntimeOptions extends Partial<RuntimeOptions> {
    clock?: FakeClock;
}
```
