# @kraftwizard/workflow-core — public API

Every export, by entry point, with its signature. Generated from the built
declarations by `npm run api:report -- --update`; CI fails when the exports
or their signatures differ from this file, so a change to the public API is
a reviewed change here. Each line is a semver commitment.

## `@kraftwizard/workflow-core`

207 exports.

| Export | Kind |
|---|---|
| `AUTH_SCHEMES` | const |
| `Activation` | interface |
| `Actor` | interface |
| `AppEventType` | interface |
| `ApprovalDelivery` | interface |
| `ApprovalVote` | interface |
| `Attempt` | interface |
| `AuditAction` | type |
| `AuditEvent` | interface |
| `AuthScheme` | interface |
| `AuthSchemeId` | type |
| `BUILT_IN_CONNECTIONS` | const |
| `BUILT_IN_STEPS` | const |
| `BUILT_IN_STEP_TYPES` | const |
| `Branch` | interface |
| `BusinessCalendar` | interface |
| `CODE_STEP` | const |
| `CORE_HANDLERS` | const |
| `CanvasColor` | type |
| `CanvasGroup` | interface |
| `CanvasLayout` | interface |
| `CanvasNote` | interface |
| `Clock` | interface |
| `Condition` | interface |
| `Connection` | interface |
| `ConnectionAuth` | type |
| `ConnectionManifest` | interface |
| `ConnectionType` | type |
| `ConnectionUse` | interface |
| `CreateRunHook` | type |
| `CreatedRun` | interface |
| `CredentialsAdapter` | interface |
| `CronParse` | type |
| `CronSchedule` | interface |
| `DECISION_FIELD_TYPES` | const |
| `DEFAULT_LIMITS` | const |
| `DecisionField` | interface |
| `DecisionFieldType` | type |
| `DecisionForm` | interface |
| `DecisionIssue` | interface |
| `DecisionValuesError` | class |
| `DefinitionDiff` | interface |
| `DequeueOptions` | interface |
| `EmailHandlerOptions` | interface |
| `EmailResult` | type |
| `ErrorPath` | interface |
| `EventListener` | type |
| `FEATURES` | const |
| `FINAL_STATUSES` | const |
| `FatalError` | class |
| `Feature` | type |
| `FlowControl` | interface |
| `FormatVersionError` | class |
| `GraphIndex` | interface |
| `HASH_PREFIX` | const |
| `InboundEmail` | interface |
| `InboundKind` | type |
| `InboundLimit` | type |
| `InboundRequest` | interface |
| `InboundVerdict` | type |
| `InputError` | class |
| `InvalidDefinitionError` | class |
| `IssueCode` | type |
| `IssueLevel` | type |
| `Job` | interface |
| `JobKind` | type |
| `JsonSchema` | type |
| `LOOP_TYPES` | const |
| `LeasedJob` | interface |
| `LimitError` | class |
| `Limits` | interface |
| `Logger` | interface |
| `LoopFrame` | interface |
| `MASKED` | const |
| `MemoryQueue` | class |
| `MemoryStorage` | class |
| `Metrics` | interface |
| `MigrateResult` | interface |
| `NodeOptions` | interface |
| `OPERATORS` | const |
| `Operator` | interface |
| `OperatorId` | type |
| `OutboxJob` | interface |
| `OutboxWrite` | interface |
| `OutputSchemaError` | class |
| `PRIORITY_PLACES` | const |
| `Page` | interface |
| `PerMinute` | type |
| `Promotion` | interface |
| `QueueAdapter` | interface |
| `QuotaError` | class |
| `REDACTED` | const |
| `RESERVED_NAMESPACES` | const |
| `RESERVED_PORTS` | const |
| `RUNTIME_VERSION` | const |
| `RateLimitError` | class |
| `RetryableError` | class |
| `RunError` | interface |
| `RunEvent` | interface |
| `RunEventType` | type |
| `RunExport` | interface |
| `RunFilter` | interface |
| `RunMode` | type |
| `RunRecord` | interface |
| `RunState` | interface |
| `RunStateError` | class |
| `RunStatus` | type |
| `Runtime` | type |
| `RuntimeOptions` | interface |
| `SCHEMA_VERSION` | const |
| `STEP_ID` | const |
| `SampleHandler` | type |
| `ScheduleRecord` | interface |
| `SettingsField` | interface |
| `Span` | interface |
| `StartInfo` | interface |
| `StartOptions` | interface |
| `StartSource` | type |
| `StepContext` | interface |
| `StepError` | class |
| `StepGroup` | type |
| `StepHandler` | type |
| `StepManifest` | interface |
| `StepPort` | interface |
| `StepRecord` | interface |
| `StepRegistry` | class |
| `StepResult` | type |
| `StorageAdapter` | interface |
| `StoredRun` | interface |
| `TenantData` | interface |
| `TenantExport` | interface |
| `TestCase` | interface |
| `TestCaseResult` | interface |
| `TestMode` | type |
| `TimeUnit` | type |
| `TokenError` | class |
| `Tracer` | interface |
| `ValidateOptions` | interface |
| `ValidationIssue` | interface |
| `ValidationResult` | interface |
| `ValueChange` | interface |
| `WaitKind` | type |
| `WaitRecord` | interface |
| `WaitRequest` | type |
| `WebhookHandlerOptions` | interface |
| `WebhookRequest` | interface |
| `WebhookResponse` | interface |
| `WorkflowDefinition` | interface |
| `WorkflowEdge` | interface |
| `WorkflowNode` | interface |
| `WorkflowSettings` | interface |
| `addTime` | function |
| `ancestors` | function |
| `calendarProblems` | function |
| `canonicalJson` | function |
| `checkDecisionValues` | function |
| `checkTestCase` | function |
| `compare` | function |
| `connectionUses` | function |
| `createEmailHandler` | function |
| `createRuntime` | function |
| `createStepRegistry` | function |
| `createWebhookHandler` | function |
| `decisionFormProblems` | function |
| `definitionHash` | function |
| `descendants` | function |
| `describeCron` | function |
| `diffDefinitions` | function |
| `evaluateConditions` | function |
| `featuresUsed` | function |
| `flowProblems` | function |
| `hashValue` | const |
| `indexGraph` | function |
| `isFeature` | const |
| `isLoopType` | const |
| `isOperator` | const |
| `isTimeZone` | function |
| `isWorkingUnit` | const |
| `loopBody` | function |
| `loopOf` | function |
| `matchesFilter` | function |
| `memoryInboundLimiter` | function |
| `migrate` | function |
| `nextRuns` | function |
| `outputOf` | function |
| `parseCron` | function |
| `parseWhen` | function |
| `portOf` | const |
| `portsOf` | function |
| `promote` | function |
| `redact` | function |
| `runExport` | function |
| `safeEqual` | function |
| `sampleDecisionValues` | function |
| `sampleFromSchema` | function |
| `schemaIssues` | function |
| `sha256` | function |
| `signWebhook` | function |
| `switchPorts` | function |
| `systemClock` | const |
| `testCaseProblems` | function |
| `topoOrder` | function |
| `validate` | function |
| `valueChanges` | function |
| `verifyWebhook` | function |
| `workflowSchema` | const |
| `zonedTime` | function |

<details><summary>Signatures</summary>

```ts
AUTH_SCHEMES: AuthScheme[]
Activation: { activatedAt: string; definitionHash: string; event?: string | undefined; tenantId: string; version: number | null; workflowId: string }
Actor: { id: string; name?: string | undefined; type: 'user' | 'api' | 'system' }
AppEventType: { description?: string | undefined; label: string; payload: JsonSchema; type: string }
ApprovalDelivery: { deadline?: string | undefined; form?: DecisionForm | undefined; kind: 'requested' | 'reminded' | 'escalated'; message?: string | undefined; nodeId: string; runId: string; tenantId: string; to: { approver: string; token: string; links?: { approve: string; reject: string; }; }[]; waitId: string; workflowId: string }
ApprovalVote: { at: string; by: string; comment?: string | null | undefined; decision: 'approved' | 'rejected'; values?: Record<string, unknown> | undefined }
Attempt: { endedAt?: string | undefined; error?: { code: string; message: string; retryable: boolean; field?: string; } | undefined; startedAt: string }
AuditAction: 'run.cancelled' | 'run.paused' | 'run.resumed' | 'run.retried' | 'run.replayed' | 'run.step_skipped' | 'run.migrated' | 'run.rerun' | 'approval.decided' | 'workflow.activated' | 'workflow.deactivated' | 'runs.deleted' | 'tenant.exported' | 'tenant.deleted' | 'credential.used'
AuditEvent: { action: AuditAction; actor: Actor; at: string; data?: Record<string, unknown> | undefined; id: string; schema: 'kw.audit/1'; target: { type: 'run' | 'workflow' | 'tenant'; id: string; workflowId?: string; }; tenantId: string }
AuthScheme: { fields: SettingsField[]; id: AuthSchemeId; kind: 'bearer' | 'apiKey' | 'basic' | 'oauth2'; label: string }
AuthSchemeId: 'bearer' | 'apiKey' | 'basic' | 'oauth2.authorizationCode' | 'oauth2.clientCredentials'
BUILT_IN_CONNECTIONS: ConnectionManifest[]
BUILT_IN_STEPS: StepManifest[]
BUILT_IN_STEP_TYPES: string[]
Branch: { attempt: number; join?: string | undefined; loops: LoopFrame[]; next: { nodeId: string; from?: string; } | null; notBefore?: number | undefined; resume?: { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown; } | undefined; retrying?: boolean | undefined; waitId?: string | undefined }
BusinessCalendar: { days?: number[] | undefined; holidays?: string[] | undefined; hours?: { start: string; end: string; } | undefined; timezone?: string | undefined }
CODE_STEP: StepManifest
CORE_HANDLERS: Record<string, StepHandler>
CanvasColor: 'yellow' | 'blue' | 'green' | 'pink' | 'gray'
CanvasGroup: { color?: CanvasColor | undefined; id: string; label: string; nodes: string[] }
CanvasLayout: { groups?: CanvasGroup[] | undefined; notes?: CanvasNote[] | undefined }
CanvasNote: { color?: CanvasColor | undefined; height?: number | undefined; id: string; text: string; width?: number | undefined; x: number; y: number }
Clock: { now: () => number }
Condition: { left: string; op: OperatorId; right?: string | undefined }
Connection: { auth: ConnectionAuth; data?: Record<string, unknown> | undefined; id: string; status?: 'ok' | 'needs_reauth' | undefined; type: string }
ConnectionAuth: { kind: 'bearer'; token: string; } | { kind: 'apiKey'; in: 'header' | 'query'; name: string; value: string; } | { kind: 'basic'; username: string; password: string; } | { kind: 'oauth2'; accessToken: string; expiresAt?: string; }
ConnectionManifest: { auth: AuthSchemeId[]; label: string; test?: { method?: 'GET' | 'POST'; url: string; failWhen?: string; } | undefined; type: ConnectionType }
ConnectionType: 'slack' | 'http' | 'ai' | 'partner' | 'mcp' | (string & {})
ConnectionUse: { connectionId: string; field: string; nodeId: string; type?: string | undefined }
CreateRunHook: (created: CreatedRun, tx: Tx) => void | Promise<void>
CreatedRun: { events: readonly RunEvent[]; run: RunRecord }
CredentialsAdapter: { connection: (tenantId: string, connectionId: string) => Promise<Connection | undefined>; needsReauth?: ((tenantId: string, connectionId: string, reason: string) => Promise<void>) | undefined; refresh?: ((tenantId: string, connectionId: string) => Promise<Connection>) | undefined; secret: (tenantId: string, name: string) => Promise<string | undefined> }
CronParse: { ok: true; schedule: CronSchedule; } | { ok: false; error: string; }
CronSchedule: { anyDayOfMonth: boolean; anyWeekday: boolean; dayOfMonth: Set<number>; hour: Set<number>; minute: Set<number>; month: Set<number>; weekday: Set<number> }
DECISION_FIELD_TYPES: readonly ['text', 'textarea', 'email', 'number', 'select', 'radio', 'checkbox', 'date']
DEFAULT_LIMITS: Readonly<Limits>
DecisionField: { id?: string | undefined; name: string; props?: { label?: string; required?: boolean; options?: Array<string | { label: string; value: string; }>; min?: number; max?: number; maxLength?: number; helperText?: string; } | undefined; type: 'number' | 'text' | 'textarea' | 'email' | 'select' | 'radio' | 'checkbox' | 'date' }
DecisionFieldType: 'number' | 'text' | 'textarea' | 'email' | 'select' | 'radio' | 'checkbox' | 'date'
DecisionForm: { fields: DecisionField[]; id?: string | undefined; version?: string | undefined }
DecisionIssue: { field: string; message: string }
DecisionValuesError: new (issues: { field: string; message: string; }[]) { cause?: unknown; code: 'approval.values'; issues: { field: string; message: string; }[]; message: string; name: string; stack?: string | undefined }
DefinitionDiff: { added: string[]; changed: { id: string; changes: ValueChange[]; }[]; edges: { added: WorkflowEdge[]; removed: WorkflowEdge[]; }; moved: string[]; removed: string[]; same: boolean; workflow: ValueChange[] }
DequeueOptions: { leaseMs: number; limit: number; tenantCap?: ((tenantId: string) => number) | undefined; tenants?: { only?: readonly string[]; except?: readonly string[]; } | undefined }
EmailHandlerOptions: { now?: (() => number) | undefined; runtime: Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'startDetailed'> & Partial<Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'inbound'>>; storage: StorageAdapter }
EmailResult: { status: 'started' | 'duplicate'; runId: string; } | { status: 'ignored'; reason: 'workflow' | 'address' | 'subject'; }
ErrorPath: { workflowId: string }
EventListener: (event: RunEvent) => void
FEATURES: { readonly errorOutputs: 'Error outputs'; readonly approvalForms: 'Approval forms'; readonly approvalRules: 'Approval rules'; readonly businessCalendars: 'Business calendars'; readonly parallelBranches: 'Parallel branches'; readonly flowControl: 'Flow control'; readonly respondToCaller: 'Respond to the caller'; readonly subworkflows: 'Sub-workflows'; readonly whileLoops: 'Repeat loops'; readonly mcpTools: 'MCP tools'; readonly startForms: 'Start forms'; readonly switchConditions: 'Switch conditions'; readonly httpErrorChecks: 'HTTP error checks'; readonly customCode: 'Custom code'; }
FINAL_STATUSES: readonly RunStatus[]
FatalError: new (message: string, options: { code?: string; field?: string; } | undefined) { cause?: unknown; code: string; field?: string | undefined; message: string; name: string; retryAfterMs?: number | undefined; retryable: boolean; stack?: string | undefined }
Feature: 'errorOutputs' | 'approvalForms' | 'approvalRules' | 'businessCalendars' | 'parallelBranches' | 'flowControl' | 'respondToCaller' | 'subworkflows' | 'whileLoops' | 'mcpTools' | 'startForms' | 'switchConditions' | 'httpErrorChecks' | 'customCode'
FlowControl: { batch?: { size: number; seconds: number; key?: string; } | undefined; debounce?: { seconds: number; key?: string; } | undefined; priority?: 'low' | 'normal' | 'high' | undefined; steps?: { connection?: string; provider?: string; limit: number; seconds: number; }[] | undefined; throttle?: { limit: number; seconds: number; key?: string; } | undefined }
FormatVersionError: new (found: number) { cause?: unknown; code: 'format.version'; found: number; message: string; name: string; stack?: string | undefined }
GraphIndex: { byId: Map<string, WorkflowNode>; in: Map<string, WorkflowEdge[]>; out: Map<string, WorkflowEdge[]> }
HASH_PREFIX: 'sha256:'
InboundEmail: { attachments?: { name: string; size: number; contentType: string; ref?: string; }[] | undefined; from: string; html?: string | undefined; messageId?: string | undefined; receivedAt?: string | undefined; subject?: string | undefined; tenantId: string; text?: string | undefined; to: string[]; workflowId: string }
InboundKind: 'event' | 'resume' | 'webhook' | 'webhook.unverified' | 'start'
InboundLimit: (r: InboundRequest) => InboundVerdict | Promise<InboundVerdict>
InboundRequest: { kind: InboundKind; tenantId: string; workflowId?: string | undefined }
InboundVerdict: boolean | { allowed: boolean; retryAfterSeconds?: number; }
InputError: new (issues: { field: string; message: string; }[]) { cause?: unknown; code: 'input.invalid'; issues: { field: string; message: string; }[]; message: string; name: string; stack?: string | undefined }
InvalidDefinitionError: new (issues: { code: string; message: string; nodeId?: string; }[]) { cause?: unknown; code: 'definition.invalid'; issues: { code: string; message: string; nodeId?: string; }[]; message: string; name: string; stack?: string | undefined }
IssueCode: 'format.shape' | 'format.version' | 'trigger.none' | 'trigger.many' | 'step.unknown' | 'step.version' | 'step.notAllowed' | 'id.invalid' | 'id.duplicate' | 'id.reserved' | 'id.shadowsFunction' | 'edge.duplicate' | 'edge.dangling' | 'edge.port' | 'edge.toTrigger' | 'edge.self' | 'edge.fromEnd' | 'edge.fanout' | 'parallel.loop' | 'parallel.join' | 'graph.cycle' | 'graph.unreachable' | 'feature.unsupported' | 'approval.form' | 'trigger.form' | 'approval.rule' | 'calendar.invalid' | 'respond.step' | 'flow.invalid' | 'layout.invalid' | 'tests.invalid' | 'field.required' | 'field.type' | 'field.option' | 'field.cron' | 'field.range' | 'template.unclosed' | 'template.empty' | 'template.syntax' | 'template.function' | 'template.pipe' | 'secret.use' | 'ref.unknown' | 'ref.order' | 'ref.loop' | 'branch.none' | 'branch.open' | 'loop.body' | 'loop.nested'
IssueLevel: 'error' | 'warning'
Job: { id: string; kind: JobKind; priority?: number | undefined; runId: string; tenantId: string; waitId?: string | undefined; workflowCap?: number | undefined; workflowKey?: string | undefined }
JobKind: 'deadline' | 'advance' | 'wake' | 'remind' | 'escalate'
JsonSchema: { [key: string]: unknown; type?: string | string[]; description?: string; properties?: Record<string, JsonSchema>; required?: string[]; items?: JsonSchema; enum?: unknown[]; additionalProperties?: boolean | JsonSchema; format?: string; }
LOOP_TYPES: readonly string[]
LeasedJob: { deliveries: number; id: string; kind: JobKind; lease: string; priority?: number | undefined; runId: string; tenantId: string; waitId?: string | undefined; workflowCap?: number | undefined; workflowKey?: string | undefined }
LimitError: new (message: string, code: `limit.${string}`) { cause?: unknown; code: string; field?: string | undefined; message: string; name: string; retryAfterMs?: number | undefined; retryable: boolean; stack?: string | undefined }
Limits: { activeSeconds: number; countLoopIterations: boolean; definitionBytes: number; httpMaxTimeoutSeconds: number; httpResponseBytes: number; httpTimeoutSeconds: number; inlineOutputBytes: number; loopItems: number; loopStepsPerRun: number; outputBytes: number; payloadBytes: number; renderMs: number; retries: number; stateBytes: number; stepTimeoutSeconds: number; stepsPerRun: number; subworkflowDepth: number; totalSeconds: number; waitSeconds: number; webhookToleranceSeconds: number }
Logger: { debug: (message: string, fields?: Record<string, unknown>) => void; error: (message: string, fields?: Record<string, unknown>) => void; info: (message: string, fields?: Record<string, unknown>) => void; warn: (message: string, fields?: Record<string, unknown>) => void }
LoopFrame: { entry: string; failed: number; index: number; items: unknown[]; loopId: string; results: { index: number; status: 'succeeded' | 'failed'; output?: unknown; }[] }
MASKED: '[masked]'
MemoryQueue: new (clock: Clock | undefined) { ack: (job: LeasedJob) => Promise<void>; ackNow: (job: LeasedJob) => void; add: (job: Omit<Job, 'id'> & { id?: string; }, runAt?: number) => void; deleteTenant: (tenantId: string) => Promise<number>; dequeue: (o: DequeueOptions) => Promise<LeasedJob[]>; enqueue: (job: Omit<Job, 'id'> & { id?: string; }, runAt?: number) => Promise<void>; extend: (job: LeasedJob, leaseMs: number) => Promise<boolean>; jobsFor: (tenantId: string, runId: string) => Promise<Array<Pick<Job, 'kind' | 'waitId'>>>; nextDueAt: () => number | null; release: (job: LeasedJob, runAt?: number) => Promise<void>; size: number; stats: () => Promise<{ due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }>; tenantFilter: true; tenantLag: (limit: number) => Promise<Array<{ tenantId: string; due: number; oldestDueMs: number; }>> }
MemoryStorage: new (clock: Clock | undefined, options: { outbox?: MemoryQueue; onCreateRun?: CreateRunHook; } | undefined) { advanceSchedule: (tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string) => Promise<boolean>; bump: (key: string, by: number, ttlMs: number) => Promise<number>; claimOnce: (key: string, ttlMs: number) => Promise<boolean>; claimSchedules: (now: string, limit: number, leaseMs: number) => Promise<ScheduleRecord[]>; countRuns: (tenantId: string, filter: RunFilter) => Promise<number>; createRun: (run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite) => Promise<{ run: RunRecord; created: boolean; }>; deleteBlob: (tenantId: string, ref: string) => Promise<void>; deleteRuns: (tenantId: string, filter: RunFilter) => Promise<number>; deleteSchedule: (tenantId: string, workflowId: string) => Promise<void>; deleteTenant: (tenantId: string) => Promise<void>; dueSchedules: (now: string, limit: number) => Promise<ScheduleRecord[]>; exportTenant: (tenantId: string) => Promise<TenantData>; findEventListeners: (tenantId: string, eventType: string) => Promise<Activation[]>; findEventWaits: (tenantId: string, eventType: string, payload?: Record<string, unknown>) => Promise<Array<{ runId: string; wait: WaitRecord; }>>; findTokenWait: (tokenHash: string) => Promise<{ tenantId: string; runId: string; } | null>; getActivation: (tenantId: string, workflowId: string) => Promise<Activation | null>; getBlob: (tenantId: string, ref: string) => Promise<string | null>; getDefinition: (tenantId: string, hash: string) => Promise<WorkflowDefinition | null>; getRun: (tenantId: string, runId: string) => Promise<StoredRun | null>; listEvents: (tenantId: string, runId: string) => Promise<RunEvent[]>; listRuns: (tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number; }) => Promise<Page<RunRecord>>; multipleWaits: true; openRuns: () => Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>; outbox?: MemoryQueue | undefined; prune: (o: { now: string; limit: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { before: string; tenantId?: string; limit: number; }) => Promise<Record<string, number>>; putBlob: (tenantId: string, runId: string, data: string) => Promise<string>; putDefinition: (tenantId: string, hash: string, definition: WorkflowDefinition) => Promise<void>; putSchedule: (s: ScheduleRecord) => Promise<void>; releaseClaim: (key: string) => Promise<void>; saveRun: (stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite) => Promise<boolean>; setActivation: (a: Activation | { tenantId: string; workflowId: string; definitionHash: null; }) => Promise<void>; stuckRuns: (o: { quietBefore: string; limit: number; }) => Promise<Array<{ tenantId: string; runId: string; }>> }
Metrics: { counter: (name: string, value: number, attributes?: Record<string, string>) => void; gauge?: ((name: string, value: number, attributes?: Record<string, string>) => void) | undefined; histogram: (name: string, value: number, attributes?: Record<string, string>) => void }
MigrateResult: { changes: string[]; definition: WorkflowDefinition; fromVersion: number }
NodeOptions: { backoff?: 'exponential' | 'fixed' | undefined; notes?: string | undefined; onError?: 'stop' | 'continue' | undefined; retries?: number | undefined; timeout?: number | undefined }
OPERATORS: Operator[]
Operator: { id: OperatorId; label: string; symbol?: string | undefined; unary?: boolean | undefined }
OperatorId: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'notContains' | 'startsWith' | 'endsWith' | 'empty' | 'notEmpty'
OutboxJob: { job: Omit<Job, 'id'> & { id?: string; }; runAt?: number | undefined }
OutboxWrite: { ack?: LeasedJob | undefined; enqueue: OutboxJob[] }
OutputSchemaError: new (issues: string[]) { cause?: unknown; code: 'output.invalid'; issues: string[]; message: string; name: string; stack?: string | undefined }
PRIORITY_PLACES: 64
Page: { cursor?: string | undefined; items: T[] }
PerMinute: number | ((r: InboundRequest) => number)
Promotion: { changes: string[]; definition: WorkflowDefinition; missing: string[] }
QueueAdapter: { ack: (job: LeasedJob) => Promise<void>; deleteTenant?: ((tenantId: string) => Promise<number>) | undefined; dequeue: (options: DequeueOptions) => Promise<LeasedJob[]>; enqueue: (job: Omit<Job, 'id'> & { id?: string; }, runAt?: number) => Promise<void>; extend: (job: LeasedJob, leaseMs: number) => Promise<boolean>; jobsFor?: ((tenantId: string, runId: string) => Promise<Array<Pick<Job, 'kind' | 'waitId'>>>) | undefined; release: (job: LeasedJob, runAt?: number) => Promise<void>; stats: () => Promise<{ due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }>; tenantFilter?: boolean | undefined; tenantLag?: ((limit: number) => Promise<Array<{ tenantId: string; due: number; oldestDueMs: number; }>>) | undefined }
QuotaError: new (message: string) { cause?: unknown; code: 'quota.exceeded'; message: string; name: string; stack?: string | undefined }
REDACTED: '••••••'
RESERVED_NAMESPACES: readonly ['vars', 'run', 'env', 'secrets', 'item', 'index']
RESERVED_PORTS: readonly ['error']
RUNTIME_VERSION: string
RateLimitError: new (retryAfterSeconds: number) { cause?: unknown; code: 'rate.limited'; message: string; name: string; retryAfterSeconds: number; stack?: string | undefined }
RetryableError: new (message: string, options: { code?: string; retryAfterMs?: number; field?: string; } | undefined) { cause?: unknown; code: string; field?: string | undefined; message: string; name: string; retryAfterMs?: number | undefined; retryable: boolean; stack?: string | undefined }
RunError: { code: string; field?: string | undefined; message: string; nodeId?: string | undefined }
RunEvent: { at: string; data?: Record<string, unknown> | undefined; hostRef?: string | undefined; id: string; nodeId?: string | undefined; runId: string; schema: 'kw.run-event/1'; tenantId: string; type: RunEventType; version: number | null; workflowId: string }
RunEventType: 'run.cancelled' | 'run.paused' | 'run.resumed' | 'run.migrated' | 'approval.decided' | 'run.queued' | 'run.started' | 'run.waiting' | 'run.succeeded' | 'run.failed' | 'run.filtered' | 'run.timed_out' | 'step.started' | 'step.succeeded' | 'step.failed' | 'step.skipped' | 'step.waiting' | 'loop.item' | 'flow.throttled' | 'flow.debounced' | 'flow.batched' | 'branch.started' | 'branch.ended' | 'approval.requested' | 'approval.voted' | 'approval.reminded' | 'approval.escalated' | 'approval.expired' | 'schedule.fired' | 'schedule.missed' | 'connection.needsReauth' | 'limit.reached'
RunExport: { definition: WorkflowDefinition | null; events: RunEvent[]; exportedAt: string; run: RunRecord; runtime: { ran: string | null; exported: string; }; schema: 'kw.run-export/1' }
RunFilter: { from?: string | undefined; ids?: readonly string[] | undefined; mode?: RunMode | undefined; replays?: boolean | undefined; status?: RunStatus | RunStatus[] | undefined; subject?: string | undefined; to?: string | undefined; trigger?: string | undefined; version?: number | undefined; workflowId?: string | undefined }
RunMode: 'production' | 'test'
RunRecord: { activeMs: number; definitionHash: string; endedAt?: string | undefined; error?: RunError | undefined; errorPathOf?: string | undefined; hashedPaths?: string[] | undefined; held?: true | undefined; hostRef?: string | undefined; id: string; idempotencyKey?: string | undefined; input: unknown; migratedFrom?: { version: number | null; definitionHash: string; at: string; by: string; }[] | undefined; mode: RunMode; output?: unknown; parent?: { runId: string; nodeId: string; depth: number; } | undefined; priority?: number | undefined; queuedAt: string; replayOf?: string | undefined; rerunOf?: { runId: string; version: number | null; definitionHash: string; } | undefined; runtimeVersion?: string | undefined; schemaVersion: number; startedAt?: string | undefined; status: RunStatus; steps: Record<string, StepRecord>; subjects?: string[] | undefined; tenantId: string; testMode?: TestMode | undefined; trigger: { nodeId: string; type: string; }; version: number | null; waiting?: WaitRecord | undefined; waits?: WaitRecord[] | undefined; workflowId: string }
RunState: { activeSince?: number | undefined; after?: boolean | undefined; attempt: number; branches?: Branch[] | undefined; data: Record<string, unknown>; executed: number; flow?: { debounce?: { key: string; n: number; }; throttled?: boolean; } | undefined; joins?: Record<string, { arrived: string[]; ready?: boolean; fired?: boolean; }> | undefined; loopExecuted?: number | undefined; loops: LoopFrame[]; next: { nodeId: string; from?: string; } | null; resume?: { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown; } | undefined; resumes?: Record<string, { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown; }> | undefined; retrying?: boolean | undefined; secretsUsed?: string[] | undefined; skip?: { nodeId: string; output: unknown; port: string; by: string; } | undefined; test?: { outcomes?: Record<string, string>; pins?: Record<string, unknown>; breakpoints?: string[]; pausedAt?: string; released?: string; } | undefined; tick?: number | undefined; vars: Record<string, unknown> }
RunStateError: new (message: string) { cause?: unknown; code: 'run.state'; message: string; name: string; stack?: string | undefined }
RunStatus: 'queued' | 'running' | 'waiting' | 'paused' | 'succeeded' | 'failed' | 'filtered' | 'cancelled' | 'timed_out'
Runtime: { start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }
RuntimeOptions: { allowedSteps?: ((tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>) | undefined; approvalLink?: ((info: { token: string; decision: 'approved' | 'rejected'; tenantId: string; runId: string; }) => string) | undefined; audit?: ((event: AuditEvent) => void | Promise<void>) | undefined; beforeStart?: ((info: StartInfo) => void | { hostRef?: string; } | Promise<void | { hostRef?: string; }>) | undefined; calendars?: ((tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>) | undefined; checkDecision?: ((form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => { values: Record<string, unknown>; issues: DecisionIssue[]; }) | undefined; clock?: Clock | undefined; credentials?: CredentialsAdapter | undefined; dedupeMs?: number | undefined; deliverApproval?: ((delivery: ApprovalDelivery) => void | Promise<void>) | undefined; dontStore?: readonly string[] | ((run: { tenantId: string; workflowId: string; }) => readonly string[] | null | undefined) | undefined; env?: Record<string, unknown> | undefined; handlers?: Record<string, StepHandler> | undefined; inboundLimit?: InboundLimit | undefined; limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>) | undefined; loadWorkflow?: ((tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>) | undefined; logger?: Logger | undefined; maxDeliveries?: number | undefined; metrics?: Metrics | undefined; paused?: ((tenantId: string, workflowId: string) => boolean | Promise<boolean>) | undefined; pools?: Record<string, readonly string[]> | undefined; queue: QueueAdapter; redactEnv?: readonly string[] | undefined; registry?: StepRegistry | undefined; samples?: Record<string, SampleHandler> | undefined; storage: StorageAdapter; tenantConcurrency?: number | ((tenantId: string) => number) | undefined; tracer?: Tracer | undefined; workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined) | undefined }
SCHEMA_VERSION: 1
STEP_ID: RegExp
SampleHandler: (ctx: StepContext) => unknown
ScheduleRecord: { cron: string; definitionHash: string; missed: 'once' | 'all' | 'skip'; nextAt: string; tenantId: string; timezone: string; workflowId: string }
SettingsField: { connection?: ConnectionType | undefined; defaultValue?: unknown; id: string; name: string; props: { label: string; required?: boolean; placeholder?: string; helperText?: string; options?: Array<{ label: string; value: string; } | string>; min?: number; max?: number; rows?: number; columnSpan?: number; }; source?: string | undefined; template?: boolean | undefined; type: string }
Span: { end: () => void; recordError?: ((error: unknown) => void) | undefined; setAttribute?: ((key: string, value: string | number | boolean) => void) | undefined }
StartInfo: { errorPathOf?: string | undefined; hostRef?: string | undefined; mode: RunMode; parent?: { runId: string; nodeId: string; depth: number; } | undefined; replayOf?: string | undefined; rerunOf?: { runId: string; version: number | null; definitionHash: string; } | undefined; source: StartSource; tenantId: string; workflowId: string }
StartOptions: { allowedSteps?: readonly string[] | null | undefined; batchOf?: boolean | undefined; breakpoints?: readonly string[] | undefined; errorPathOf?: string | undefined; hostRef?: string | undefined; idempotencyKey?: string | undefined; mode?: RunMode | undefined; notBefore?: number | undefined; outcomes?: Record<string, string> | undefined; parent?: { runId: string; nodeId: string; depth: number; } | undefined; pins?: Record<string, unknown> | undefined; preview?: boolean | undefined; previewIgnored?: boolean | undefined; replayOf?: string | undefined; rerunOf?: { runId: string; version: number | null; definitionHash: string; } | undefined; source?: StartSource | undefined; subjects?: readonly string[] | undefined; tenantId: string; testMode?: TestMode | undefined }
StartSource: 'event' | 'email' | 'manual' | 'form' | 'webhook' | 'schedule' | 'record' | 'replay' | 'rerun' | 'errorPath' | 'subworkflow'
StepContext: { addTime: (amount: number, unit: string) => Date; attempt: number; connection: (connectionId: string) => Promise<Connection>; dry: boolean; env: Record<string, unknown>; from?: string | undefined; idempotencyKey: string; joined?: string[] | undefined; limits: Readonly<Limits>; log: Logger; loopResult?: { count: number; results: LoopFrame['results']; failed: number; } | undefined; manifest: StepManifest; mode: RunMode; needsReauth: (connectionId: string, reason: string) => Promise<void>; node: WorkflowNode; now: () => Date; outcome?: string | undefined; raw: Record<string, unknown>; render: (template: string, encode?: (value: unknown) => string) => string; resumed?: { by: 'time' | 'event' | 'decision' | 'deadline' | 'callback' | 'workflow'; payload?: unknown; } | undefined; runId: string; secret: (name: string) => Promise<string | undefined>; settings: Record<string, unknown>; signal: AbortSignal; suspend: (o: { timeoutSeconds: number; }) => { token: string; wait: { wait: WaitRequest; }; }; tenantId: string; timezone: string; value: (template: string) => unknown; workflowId: string }
StepError: new (message: string, code: string, retryable: boolean, retryAfterMs: number | undefined, field: string | undefined) { cause?: unknown; code: string; field?: string | undefined; message: string; name: string; retryAfterMs?: number | undefined; retryable: boolean; stack?: string | undefined }
StepGroup: 'Triggers' | 'Logic' | 'Actions' | 'AI' | 'Utilities'
StepHandler: (ctx: StepContext) => StepResult | Promise<StepResult>
StepManifest: { description: string; docsUrl?: string | undefined; event?: string | undefined; external?: boolean | undefined; group: StepGroup; icon: string; label: string; migrate?: ((settings: Record<string, unknown>, fromVersion: number) => Record<string, unknown>) | undefined; output: JsonSchema; outputFor?: ((settings: Record<string, unknown>) => JsonSchema) | undefined; partner?: boolean | undefined; ports: StepPort[] | ((settings: Record<string, unknown>) => StepPort[]); settings: SettingsField[]; trigger?: boolean | undefined; type: string; version: number; wait?: WaitKind | undefined }
StepPort: { id: string; label: string }
StepRecord: { attempts: Attempt[]; childRunId?: string | undefined; iterations?: { index: number; status: 'succeeded' | 'failed'; output?: unknown; }[] | undefined; manual?: { by: string; at: string; } | undefined; output?: unknown; outputRef?: string | undefined; pinned?: boolean | undefined; port?: string | undefined; skipReason?: 'branch' | 'disabled' | undefined; status: 'running' | 'waiting' | 'succeeded' | 'failed' | 'skipped'; warning?: string | undefined }
StepRegistry: new (manifests: Iterable<StepManifest> | undefined) { allowedTypes: (allowlist: readonly string[] | null | undefined) => Set<string>; event: (type: string) => AppEventType | undefined; events: () => AppEventType[]; get: (type: string) => StepManifest | undefined; has: (type: string) => boolean; list: () => StepManifest[]; register: (manifest: StepManifest) => StepRegistry; registerEvent: (e: AppEventType) => StepRegistry }
StepResult: { output?: unknown; port?: string; warning?: string; vars?: Record<string, unknown>; } | { wait: WaitRequest; } | { end: { status: 'succeeded' | 'failed'; message?: string; }; } | { filtered: true; output?: unknown; } | { loop: { items: unknown[]; }; }
StorageAdapter: { advanceSchedule: (tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string) => Promise<boolean>; bump?: ((key: string, by: number, ttlMs: number) => Promise<number>) | undefined; claimOnce: (key: string, ttlMs: number) => Promise<boolean>; claimSchedules?: ((now: string, limit: number, leaseMs: number) => Promise<ScheduleRecord[]>) | undefined; countRuns: (tenantId: string, filter: RunFilter) => Promise<number>; createRun: (run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite) => Promise<{ run: RunRecord; created: boolean; }>; deleteBlob?: ((tenantId: string, ref: string) => Promise<void>) | undefined; deleteRuns: (tenantId: string, filter: RunFilter) => Promise<number>; deleteSchedule: (tenantId: string, workflowId: string) => Promise<void>; deleteTenant?: ((tenantId: string) => Promise<void>) | undefined; dueSchedules: (now: string, limit: number) => Promise<ScheduleRecord[]>; exportTenant?: ((tenantId: string) => Promise<TenantData>) | undefined; findEventListeners: (tenantId: string, eventType: string) => Promise<Activation[]>; findEventWaits: (tenantId: string, eventType: string, payload?: Record<string, unknown>) => Promise<Array<{ runId: string; wait: WaitRecord; }>>; findTokenWait: (tokenHash: string) => Promise<{ tenantId: string; runId: string; } | null>; getActivation: (tenantId: string, workflowId: string) => Promise<Activation | null>; getBlob: (tenantId: string, ref: string) => Promise<string | null>; getDefinition: (tenantId: string, hash: string) => Promise<WorkflowDefinition | null>; getRun: (tenantId: string, runId: string) => Promise<StoredRun | null>; listEvents: (tenantId: string, runId: string) => Promise<RunEvent[]>; listRuns: (tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number; }) => Promise<Page<RunRecord>>; multipleWaits?: boolean | undefined; openRuns?: (() => Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>) | undefined; outbox?: QueueAdapter | undefined; prune?: ((o: { now: string; limit: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>) | undefined; pruneRuns?: ((o: { before: string; tenantId?: string; limit: number; }) => Promise<Record<string, number>>) | undefined; putBlob: (tenantId: string, runId: string, data: string) => Promise<string>; putDefinition: (tenantId: string, hash: string, definition: WorkflowDefinition) => Promise<void>; putSchedule: (schedule: ScheduleRecord) => Promise<void>; releaseClaim?: ((key: string) => Promise<void>) | undefined; saveRun: (stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite) => Promise<boolean>; setActivation: (activation: Activation | { tenantId: string; workflowId: string; definitionHash: null; }) => Promise<void>; stuckRuns?: ((o: { quietBefore: string; limit: number; }) => Promise<Array<{ tenantId: string; runId: string; }>>) | undefined }
StoredRun: { rev: number; run: RunRecord; state: RunState }
TenantData: { activations: Activation[]; definitions: { hash: string; definition: WorkflowDefinition; }[]; runs: { run: RunRecord; state: RunState; events: RunEvent[]; blobs: Record<string, string>; }[]; schedules: ScheduleRecord[] }
TenantExport: { activations: Activation[]; definitions: { hash: string; definition: WorkflowDefinition; }[]; exportedAt: string; runs: { run: RunRecord; state: RunState; events: RunEvent[]; blobs: Record<string, string>; }[]; schedules: ScheduleRecord[]; schema: 'kw.tenant-export/1'; tenantId: string }
TestCase: { expect: { status?: string; ran?: string[]; skipped?: string[]; outputs?: Record<string, unknown>; }; id: string; input: unknown; name: string; outcomes?: Record<string, string> | undefined; pins?: Record<string, unknown> | undefined }
TestCaseResult: { failures: string[]; id: string; name: string; pass: boolean; runId?: string | undefined }
TestMode: 'dry' | 'live'
TimeUnit: 'minutes' | 'hours' | 'days' | 'workingHours' | 'workingDays'
TokenError: new (code: 'token.invalid' | 'token.used' | 'token.expired', message: string) { cause?: unknown; code: 'token.invalid' | 'token.used' | 'token.expired'; message: string; name: string; stack?: string | undefined }
Tracer: { startSpan: (name: string, attributes: Record<string, string | number | boolean>, options?: { parent?: Span; startTime?: number; }) => Span }
ValidateOptions: { allowedSteps?: readonly string[] | null | undefined; registry?: StepRegistry | undefined }
ValidationIssue: { code: IssueCode; edgeId?: string | undefined; field?: string | undefined; level: IssueLevel; message: string; nodeId?: string | undefined; path?: string | undefined }
ValidationResult: { issues: ValidationIssue[]; ok: boolean }
ValueChange: { after: unknown; before: unknown; path: string }
WaitKind: 'delay' | 'event' | 'approval' | 'callback' | 'workflow'
WaitRecord: { approver?: string | undefined; approvers?: string[] | undefined; child?: string | undefined; deadline?: string | undefined; escalateAt?: string | undefined; escalateTo?: string | undefined; escalatedTo?: string | undefined; event?: { type: string; matchKey: string; matchValue: string; } | undefined; form?: DecisionForm | undefined; id: string; iteration?: number | undefined; kind: WaitKind; links?: boolean | undefined; message?: string | undefined; nodeId: string; remindEveryMs?: number | undefined; resumeAt?: string | undefined; rule?: { kind: 'any' | 'all' | 'count'; required?: number; } | undefined; since: string; timeoutPort?: string | undefined; tokenApprovers?: Record<string, string> | undefined; tokenHashes?: string[] | undefined; votes?: ApprovalVote[] | undefined }
WaitRequest: { kind: 'delay'; until: Date; } | { kind: 'event'; event: { type: string; matchKey: string; matchValue: string; }; deadline: Date; timeoutPort: string; } | { kind: 'approval'; approver: string; message: string; deadline: Date; timeoutPort: string; links: boolean; form?: DecisionForm; approvers?: string[]; rule?: { kind: 'any' | 'all' | 'count'; required?: number; }; remindEveryMs?: number; escalate?: { at: Date; to: string; }; } | { kind: 'callback'; tokenHash: string; deadline: Date; } | { kind: 'workflow'; runId: string; deadline: Date; }
WebhookHandlerOptions: { clock?: Clock | undefined; credentials?: CredentialsAdapter | undefined; payloadBytes?: number | undefined; pollMs?: number | undefined; runtime: Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'startDetailed'> & Partial<Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'inbound'>>; storage: StorageAdapter; toleranceSeconds?: number | ((tenantId: string) => number) | undefined }
WebhookRequest: { body: string; headers: Record<string, string | undefined> | Headers; method: string; query?: Record<string, string> | undefined; tenantId: string; workflowId: string }
WebhookResponse: { body: { [key: string]: unknown; runId?: string; duplicate?: boolean; error?: string; retryAfterSeconds?: number; }; headers?: Record<string, string> | undefined; status: number }
WorkflowDefinition: { $schema?: string | undefined; description?: string | undefined; edges: WorkflowEdge[]; id: string; layout?: CanvasLayout | undefined; meta?: Record<string, unknown> | undefined; name: string; nodes: WorkflowNode[]; requires?: string[] | undefined; schemaVersion: number; settings?: WorkflowSettings | undefined; tests?: TestCase[] | undefined; version?: number | undefined }
WorkflowEdge: { from: string; id: string; port?: string | undefined; to: string }
WorkflowNode: { disabled?: boolean | undefined; id: string; meta?: Record<string, unknown> | undefined; name?: string | undefined; options?: NodeOptions | undefined; settings: Record<string, unknown>; type: string; typeVersion?: number | undefined; x?: number | undefined; y?: number | undefined }
WorkflowSettings: { calendar?: string | BusinessCalendar | undefined; errorPath?: ErrorPath | undefined; flow?: FlowControl | undefined; host?: Record<string, unknown> | undefined; limits?: { activeSeconds?: number; totalSeconds?: number; } | undefined; retries?: number | undefined; timezone?: string | undefined }
addTime: (from: Date, amount: number, unit: TimeUnit | string, calendar: BusinessCalendar | undefined, timeZone?: string) => Date
ancestors: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex) => Set<string>
calendarProblems: (cal: unknown) => string[]
canonicalJson: (value: unknown) => string
checkDecisionValues: (form: DecisionForm, input: unknown) => { values: Record<string, unknown>; issues: DecisionIssue[]; }
checkTestCase: (tc: TestCase, run: { id?: string; status: string; steps: Record<string, { status: string; output?: unknown; }>; }) => TestCaseResult
compare: (op: OperatorId, left: unknown, right: unknown) => boolean
connectionUses: (definition: Pick<WorkflowDefinition, 'nodes'>, registry?: StepRegistry) => ConnectionUse[]
createEmailHandler: (o: EmailHandlerOptions) => (mail: InboundEmail) => Promise<EmailResult>
createRuntime: (options: RuntimeOptions) => { start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }
createStepRegistry: (extra?: Iterable<StepManifest>) => StepRegistry
createWebhookHandler: (o: WebhookHandlerOptions) => (req: WebhookRequest) => Promise<WebhookResponse>
decisionFormProblems: (form: unknown) => string[]
definitionHash: (definition: unknown) => string
descendants: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex) => Set<string>
describeCron: (expression: string) => string
diffDefinitions: (a: WorkflowDefinition, b: WorkflowDefinition) => DefinitionDiff
evaluateConditions: (conditions: Condition[], logic: 'all' | 'any', valueOf: (template: string) => unknown) => boolean
featuresUsed: (def: Partial<WorkflowDefinition> | Record<string, unknown>) => Feature[]
flowProblems: (flow: unknown) => Array<[string, string]>
hashValue: (value: unknown) => string
indexGraph: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>) => GraphIndex
isFeature: (name: string) => name is Feature
isLoopType: (type: string | undefined) => boolean
isOperator: (id: unknown) => id is OperatorId
isTimeZone: (timeZone: string) => boolean
isWorkingUnit: (unit: unknown) => unit is 'workingHours' | 'workingDays'
loopBody: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, loopId: string, index?: GraphIndex) => Set<string>
loopOf: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, id: string, index?: GraphIndex) => string | null
matchesFilter: (run: RunRecord, f: RunFilter) => boolean
memoryInboundLimiter: (o: { perMinute: PerMinute; now?: () => number; }) => InboundLimit
migrate: (input: unknown, registry?: StepRegistry) => MigrateResult
nextRuns: (expression: string, timeZone?: string, count?: number, from?: Date) => Date[]
outputOf: (registry: StepRegistry, type: string, settings?: Record<string, unknown>) => JsonSchema | undefined
parseCron: (expression: string) => CronParse
parseWhen: (text: string, timeZone: string) => Date | null
portOf: (edge: WorkflowEdge) => string
portsOf: (manifest: StepManifest, settings?: Record<string, unknown>) => StepPort[]
promote: (input: WorkflowDefinition, o?: { connections?: Record<string, string>; values?: Record<string, string>; }) => Promotion
redact: <T>(value: T, secrets: readonly string[]) => T
runExport: (o: { run: RunRecord; events?: RunEvent[]; definition?: WorkflowDefinition | null; sensitive?: readonly string[]; now?: Date; }) => RunExport
safeEqual: (a: string, b: string) => boolean
sampleDecisionValues: (form: DecisionForm) => Record<string, unknown>
sampleFromSchema: (schema: JsonSchema | undefined, key?: string, depth?: number) => unknown
schemaIssues: (schema: JsonSchema | undefined, value: unknown, path?: string) => string[]
sha256: (text: string) => string
signWebhook: (secret: string, id: string, timestamp: number | string, body: string) => Promise<string>
switchPorts: (settings: Record<string, unknown>) => StepPort[]
systemClock: Clock
testCaseProblems: (tests: unknown, stepIds: Set<string>) => Array<[string, string]>
topoOrder: (def: Pick<WorkflowDefinition, 'nodes' | 'edges'>, index?: GraphIndex) => string[]
validate: (input: unknown, options?: ValidateOptions) => ValidationResult
valueChanges: (before: unknown, after: unknown, path?: string) => ValueChange[]
verifyWebhook: (secrets: string[], h: { id?: string; timestamp?: string; signature?: string; }, body: string, o?: { now?: number; toleranceSeconds?: number; }) => Promise<boolean>
workflowSchema: Readonly<Record<string, unknown>>
zonedTime: (wall: number, timeZone: string) => number
```

</details>

## `@kraftwizard/workflow-core/runtime`

17 exports.

| Export | Kind |
|---|---|
| `ApprovalDelivery` | interface |
| `Clock` | interface |
| `DEFAULT_LIMITS` | const |
| `EventListener` | type |
| `Limits` | interface |
| `MemoryQueue` | class |
| `MemoryStorage` | class |
| `Metrics` | interface |
| `Runtime` | type |
| `RuntimeOptions` | interface |
| `Span` | interface |
| `StartInfo` | interface |
| `StartOptions` | interface |
| `StartSource` | type |
| `Tracer` | interface |
| `createRuntime` | function |
| `systemClock` | const |

<details><summary>Signatures</summary>

```ts
ApprovalDelivery: { deadline?: string | undefined; form?: DecisionForm | undefined; kind: 'requested' | 'reminded' | 'escalated'; message?: string | undefined; nodeId: string; runId: string; tenantId: string; to: { approver: string; token: string; links?: { approve: string; reject: string; }; }[]; waitId: string; workflowId: string }
Clock: { now: () => number }
DEFAULT_LIMITS: Readonly<Limits>
EventListener: (event: RunEvent) => void
Limits: { activeSeconds: number; countLoopIterations: boolean; definitionBytes: number; httpMaxTimeoutSeconds: number; httpResponseBytes: number; httpTimeoutSeconds: number; inlineOutputBytes: number; loopItems: number; loopStepsPerRun: number; outputBytes: number; payloadBytes: number; renderMs: number; retries: number; stateBytes: number; stepTimeoutSeconds: number; stepsPerRun: number; subworkflowDepth: number; totalSeconds: number; waitSeconds: number; webhookToleranceSeconds: number }
MemoryQueue: new (clock: Clock | undefined) { ack: (job: LeasedJob) => Promise<void>; ackNow: (job: LeasedJob) => void; add: (job: Omit<Job, 'id'> & { id?: string; }, runAt?: number) => void; deleteTenant: (tenantId: string) => Promise<number>; dequeue: (o: DequeueOptions) => Promise<LeasedJob[]>; enqueue: (job: Omit<Job, 'id'> & { id?: string; }, runAt?: number) => Promise<void>; extend: (job: LeasedJob, leaseMs: number) => Promise<boolean>; jobsFor: (tenantId: string, runId: string) => Promise<Array<Pick<Job, 'kind' | 'waitId'>>>; nextDueAt: () => number | null; release: (job: LeasedJob, runAt?: number) => Promise<void>; size: number; stats: () => Promise<{ due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }>; tenantFilter: true; tenantLag: (limit: number) => Promise<Array<{ tenantId: string; due: number; oldestDueMs: number; }>> }
MemoryStorage: new (clock: Clock | undefined, options: { outbox?: MemoryQueue; onCreateRun?: CreateRunHook; } | undefined) { advanceSchedule: (tenantId: string, workflowId: string, fromNextAt: string, toNextAt: string) => Promise<boolean>; bump: (key: string, by: number, ttlMs: number) => Promise<number>; claimOnce: (key: string, ttlMs: number) => Promise<boolean>; claimSchedules: (now: string, limit: number, leaseMs: number) => Promise<ScheduleRecord[]>; countRuns: (tenantId: string, filter: RunFilter) => Promise<number>; createRun: (run: RunRecord, state: RunState, events: RunEvent[], dedupeMs: number, jobs?: OutboxWrite) => Promise<{ run: RunRecord; created: boolean; }>; deleteBlob: (tenantId: string, ref: string) => Promise<void>; deleteRuns: (tenantId: string, filter: RunFilter) => Promise<number>; deleteSchedule: (tenantId: string, workflowId: string) => Promise<void>; deleteTenant: (tenantId: string) => Promise<void>; dueSchedules: (now: string, limit: number) => Promise<ScheduleRecord[]>; exportTenant: (tenantId: string) => Promise<TenantData>; findEventListeners: (tenantId: string, eventType: string) => Promise<Activation[]>; findEventWaits: (tenantId: string, eventType: string, payload?: Record<string, unknown>) => Promise<Array<{ runId: string; wait: WaitRecord; }>>; findTokenWait: (tokenHash: string) => Promise<{ tenantId: string; runId: string; } | null>; getActivation: (tenantId: string, workflowId: string) => Promise<Activation | null>; getBlob: (tenantId: string, ref: string) => Promise<string | null>; getDefinition: (tenantId: string, hash: string) => Promise<WorkflowDefinition | null>; getRun: (tenantId: string, runId: string) => Promise<StoredRun | null>; listEvents: (tenantId: string, runId: string) => Promise<RunEvent[]>; listRuns: (tenantId: string, filter: RunFilter, page: { cursor?: string; limit: number; }) => Promise<Page<RunRecord>>; multipleWaits: true; openRuns: () => Promise<Partial<Record<'queued' | 'running' | 'waiting' | 'paused', number>>>; outbox?: MemoryQueue | undefined; prune: (o: { now: string; limit: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { before: string; tenantId?: string; limit: number; }) => Promise<Record<string, number>>; putBlob: (tenantId: string, runId: string, data: string) => Promise<string>; putDefinition: (tenantId: string, hash: string, definition: WorkflowDefinition) => Promise<void>; putSchedule: (s: ScheduleRecord) => Promise<void>; releaseClaim: (key: string) => Promise<void>; saveRun: (stored: StoredRun, events: RunEvent[], jobs?: OutboxWrite) => Promise<boolean>; setActivation: (a: Activation | { tenantId: string; workflowId: string; definitionHash: null; }) => Promise<void>; stuckRuns: (o: { quietBefore: string; limit: number; }) => Promise<Array<{ tenantId: string; runId: string; }>> }
Metrics: { counter: (name: string, value: number, attributes?: Record<string, string>) => void; gauge?: ((name: string, value: number, attributes?: Record<string, string>) => void) | undefined; histogram: (name: string, value: number, attributes?: Record<string, string>) => void }
Runtime: { start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }
RuntimeOptions: { allowedSteps?: ((tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>) | undefined; approvalLink?: ((info: { token: string; decision: 'approved' | 'rejected'; tenantId: string; runId: string; }) => string) | undefined; audit?: ((event: AuditEvent) => void | Promise<void>) | undefined; beforeStart?: ((info: StartInfo) => void | { hostRef?: string; } | Promise<void | { hostRef?: string; }>) | undefined; calendars?: ((tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>) | undefined; checkDecision?: ((form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => { values: Record<string, unknown>; issues: DecisionIssue[]; }) | undefined; clock?: Clock | undefined; credentials?: CredentialsAdapter | undefined; dedupeMs?: number | undefined; deliverApproval?: ((delivery: ApprovalDelivery) => void | Promise<void>) | undefined; dontStore?: readonly string[] | ((run: { tenantId: string; workflowId: string; }) => readonly string[] | null | undefined) | undefined; env?: Record<string, unknown> | undefined; handlers?: Record<string, StepHandler> | undefined; inboundLimit?: InboundLimit | undefined; limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>) | undefined; loadWorkflow?: ((tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>) | undefined; logger?: Logger | undefined; maxDeliveries?: number | undefined; metrics?: Metrics | undefined; paused?: ((tenantId: string, workflowId: string) => boolean | Promise<boolean>) | undefined; pools?: Record<string, readonly string[]> | undefined; queue: QueueAdapter; redactEnv?: readonly string[] | undefined; registry?: StepRegistry | undefined; samples?: Record<string, SampleHandler> | undefined; storage: StorageAdapter; tenantConcurrency?: number | ((tenantId: string) => number) | undefined; tracer?: Tracer | undefined; workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined) | undefined }
Span: { end: () => void; recordError?: ((error: unknown) => void) | undefined; setAttribute?: ((key: string, value: string | number | boolean) => void) | undefined }
StartInfo: { errorPathOf?: string | undefined; hostRef?: string | undefined; mode: RunMode; parent?: { runId: string; nodeId: string; depth: number; } | undefined; replayOf?: string | undefined; rerunOf?: { runId: string; version: number | null; definitionHash: string; } | undefined; source: StartSource; tenantId: string; workflowId: string }
StartOptions: { allowedSteps?: readonly string[] | null | undefined; batchOf?: boolean | undefined; breakpoints?: readonly string[] | undefined; errorPathOf?: string | undefined; hostRef?: string | undefined; idempotencyKey?: string | undefined; mode?: RunMode | undefined; notBefore?: number | undefined; outcomes?: Record<string, string> | undefined; parent?: { runId: string; nodeId: string; depth: number; } | undefined; pins?: Record<string, unknown> | undefined; preview?: boolean | undefined; previewIgnored?: boolean | undefined; replayOf?: string | undefined; rerunOf?: { runId: string; version: number | null; definitionHash: string; } | undefined; source?: StartSource | undefined; subjects?: readonly string[] | undefined; tenantId: string; testMode?: TestMode | undefined }
StartSource: 'manual' | 'form' | 'webhook' | 'schedule' | 'event' | 'email' | 'record' | 'replay' | 'rerun' | 'errorPath' | 'subworkflow'
Tracer: { startSpan: (name: string, attributes: Record<string, string | number | boolean>, options?: { parent?: Span; startTime?: number; }) => Span }
createRuntime: (options: RuntimeOptions) => { start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }
systemClock: Clock
```

</details>

## `@kraftwizard/workflow-core/git`

7 exports.

| Export | Kind |
|---|---|
| `GitAdapter` | interface |
| `GitFile` | interface |
| `fromGitFiles` | function |
| `pullFromGit` | function |
| `pushToGit` | function |
| `stableJson` | function |
| `toGitFiles` | function |

<details><summary>Signatures</summary>

```ts
GitAdapter: { commit: (files: Array<{ path: string; content: string | null; }>, message: string) => Promise<{ id: string; }>; read: (dir: string) => Promise<GitFile[]> }
GitFile: { content: string; path: string }
fromGitFiles: (files: GitFile[], o?: { registry?: StepRegistry; }) => { definitions: WorkflowDefinition[]; problems: Array<{ path: string; issues: Array<Pick<ValidationIssue, 'code' | 'message' | 'nodeId'>>; }>; }
pullFromGit: (git: GitAdapter, o?: { dir?: string; registry?: StepRegistry; }) => Promise<{ definitions: WorkflowDefinition[]; problems: Array<{ path: string; issues: Array<Pick<ValidationIssue, 'code' | 'message' | 'nodeId'>>; }>; }>
pushToGit: (git: GitAdapter, definitions: WorkflowDefinition[], o: { message: string; dir?: string; prune?: boolean; }) => Promise<{ commit: string | null; changed: string[]; }>
stableJson: (value: unknown) => string
toGitFiles: (definitions: WorkflowDefinition[], dir?: string) => GitFile[]
```

</details>

## `@kraftwizard/workflow-core/ops`

29 exports.

| Export | Kind |
|---|---|
| `Alert` | interface |
| `AlertChannel` | type |
| `AlertRule` | type |
| `AuditFilter` | interface |
| `Insights` | interface |
| `LogSink` | interface |
| `OtelApi` | interface |
| `RunComparison` | interface |
| `SecretResolver` | type |
| `WorkflowInsight` | interface |
| `auditToCsv` | function |
| `awsSecrets` | function |
| `cachedSecrets` | function |
| `compareRuns` | function |
| `datadogSink` | function |
| `forLogs` | function |
| `httpSink` | function |
| `insights` | function |
| `jsonLogger` | function |
| `matchesAudit` | function |
| `memoryAuditLog` | function |
| `memoryChannel` | function |
| `memorySink` | function |
| `otelTracer` | function |
| `secretManagerCredentials` | function |
| `splunkSink` | function |
| `streamEvents` | function |
| `vaultSecrets` | function |
| `watchAlerts` | function |

<details><summary>Signatures</summary>

```ts
Alert: { at: string; connectionId?: string | undefined; id: string; message: string; rule: 'failedRuns' | 'slowRuns' | 'missedSchedules' | 'connectionProblems'; runIds: string[]; tenantId: string; workflowId?: string | undefined }
AlertChannel: (alert: Alert) => void | Promise<void>
AlertRule: { kind: 'failedRuns'; workflowId?: string; threshold?: number; windowMinutes?: number; } | { kind: 'slowRuns'; workflowId?: string; seconds: number; } | { kind: 'missedSchedules'; workflowId?: string; } | { kind: 'connectionProblems'; }
AuditFilter: { action?: string | string[] | undefined; actor?: string | undefined; from?: string | undefined; targetId?: string | undefined; targetType?: 'run' | 'workflow' | 'tenant' | undefined; tenantId?: string | undefined; to?: string | undefined }
Insights: { bucket: 'hour' | 'day'; from: string; to: string; totals: Omit<WorkflowInsight, 'workflowId' | 'series'>; workflows: WorkflowInsight[] }
LogSink: { send: (batch: RunEvent[]) => Promise<void> }
OtelApi: { context: { active(): unknown; }; trace: { getTracer(name: string, version?: string): OtelTracer; setSpan(context: unknown, span: OtelSpan): unknown; } }
RunComparison: { input: ValueChange[]; onlyA: string[]; onlyB: string[]; outputs: { nodeId: string; changes: ValueChange[]; }[]; same: boolean; splits: { nodeId: string; a?: string; b?: string; }[]; statuses: { nodeId: string; a?: string; b?: string; }[] }
SecretResolver: (tenantId: string, name: string) => Promise<string | undefined>
WorkflowInsight: { durationMs: { p50: number; p95: number; avg: number; } | null; failed: number; other: number; runs: number; series: { at: string; runs: number; failed: number; }[]; succeeded: number; successRate: number | null; workflowId: string }
auditToCsv: (events: AuditEvent[]) => string
awsSecrets: (o: { getSecretValue: (secretId: string) => Promise<{ SecretString?: string; }>; secretId: (tenantId: string, name: string) => string; jsonKey?: string; }) => SecretResolver
cachedSecrets: (resolve: SecretResolver, o?: { ttlMs?: number; now?: () => number; }) => SecretResolver & { clear(): void; }
compareRuns: (a: RunRecord, b: RunRecord, order?: readonly string[]) => RunComparison
datadogSink: (o: { apiKey: string; site?: string; service?: string; tags?: string[]; fetch?: Fetch$1; } & GuardOptions) => LogSink
forLogs: (e: RunEvent) => RunEvent
httpSink: (o: { url: string; headers?: Record<string, string>; fetch?: Fetch$1; } & GuardOptions) => LogSink
insights: (runtime: { list(tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }): Promise<{ items: RunRecord[]; cursor?: string; }>; }, tenantId: string, o: { from: string; to: string; workflowId?: string; bucket?: 'hour' | 'day'; mode?: RunMode; }) => Promise<Insights>
jsonLogger: (o?: { write?: (line: string) => void; level?: keyof typeof LEVELS; fields?: Record<string, unknown>; now?: () => number; }) => Logger
matchesAudit: (e: AuditEvent, f: AuditFilter) => boolean
memoryAuditLog: () => { sink(e: AuditEvent): void; query(f?: AuditFilter, page?: { cursor?: string; limit?: number; }): { items: AuditEvent[]; cursor?: string; }; readonly size: number; }
memoryChannel: () => AlertChannel & { alerts: Alert[]; }
memorySink: () => LogSink & { batches: RunEvent[][]; }
otelTracer: (api: OtelApi, o?: { name?: string; version?: string; }) => Tracer
secretManagerCredentials: (o: { secret: SecretResolver; connection?: (tenantId: string, connectionId: string) => Promise<Connection | undefined>; } & Pick<CredentialsAdapter, 'refresh' | 'needsReauth'>) => CredentialsAdapter
splunkSink: (o: { url: string; token: string; index?: string; fetch?: Fetch$1; } & GuardOptions) => LogSink
streamEvents: (runtime: { on(type: RunEventType | '*', fn: EventListener): () => void; }, sink: LogSink, o?: { batchSize?: number; flushMs?: number; maxBuffered?: number; types?: RunEventType[]; tenants?: readonly string[] | ((tenantId: string) => boolean); logger?: Logger; }) => { flush(): Promise<void>; stop(): Promise<void>; readonly dropped: number; }
vaultSecrets: (o: { address: string; token: string | (() => Promise<string>); mount?: string; path: (tenantId: string, name: string) => string; field?: string; namespace?: string; fetch?: Fetch; } & GuardOptions) => SecretResolver
watchAlerts: (runtime: { on(type: RunEventType | '*', fn: EventListener): () => void; }, o: { rules: AlertRule[] | ((tenantId: string) => AlertRule[]); channels: AlertChannel[]; cooldownMinutes?: number; now?: () => number; logger?: Logger; }) => () => void
```

</details>

## `@kraftwizard/workflow-core/mcp`

10 exports.

| Export | Kind |
|---|---|
| `ExposedWorkflow` | interface |
| `JsonRpcRequest` | interface |
| `JsonRpcResponse` | interface |
| `MCP_PROTOCOL_VERSION` | const |
| `McpRequestContext` | interface |
| `McpServerOptions` | interface |
| `McpTool` | interface |
| `McpToolResult` | interface |
| `createMcpServer` | function |
| `mcpCall` | function |

<details><summary>Signatures</summary>

```ts
ExposedWorkflow: { description?: string | undefined; name?: string | undefined; workflowId: string }
JsonRpcRequest: { id?: string | number | null | undefined; jsonrpc: '2.0'; method: string; params?: Record<string, unknown> | undefined }
JsonRpcResponse: { error?: { code: number; message: string; data?: unknown; } | undefined; id: string | number | null; jsonrpc: '2.0'; result?: unknown }
MCP_PROTOCOL_VERSION: '2025-06-18'
McpRequestContext: { tenantId: string }
McpServerOptions: { allowedOrigins?: readonly string[] | ((origin: string) => boolean) | undefined; pollMs?: number | undefined; runtime: Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'startDetailed'> & Partial<Pick<{ start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }, 'inbound'>>; serverInfo?: { name: string; version: string; } | undefined; storage: StorageAdapter; tools: (tenantId: string) => readonly ExposedWorkflow[] | Promise<readonly ExposedWorkflow[]>; waitSeconds?: number | undefined }
McpTool: { description?: string | undefined; inputSchema: Record<string, unknown>; name: string }
McpToolResult: { content: { [key: string]: unknown; type: string; text?: string; }[]; isError?: boolean | undefined; structuredContent?: Record<string, unknown> | undefined }
createMcpServer: (o: McpServerOptions) => { handle: (message: unknown, context: McpRequestContext) => Promise<JsonRpcResponse | null>; fetch: (request: Request, context: McpRequestContext) => Promise<Response>; }
mcpCall: (o?: HttpOptions) => StepHandler
```

</details>

## `@kraftwizard/workflow-core/partners`

8 exports.

| Export | Kind |
|---|---|
| `HttpPartnerOptions` | interface |
| `PartnerAdapter` | interface |
| `PartnerConformanceTest` | interface |
| `PartnerUnderTest` | interface |
| `RoutedPartnerOptions` | interface |
| `describePartnerConformance` | function |
| `httpPartner` | function |
| `routedPartner` | function |

<details><summary>Signatures</summary>

```ts
HttpPartnerOptions: { allowHost?: ((host: string) => boolean) | undefined; baseUrl: string; blockHost?: ((host: string) => boolean) | undefined; fetch?: FetchLike | undefined; httpsOnly?: boolean | undefined; maxRedirects?: number | undefined; maxResponseBytes?: number | undefined; resolveHost?: ((host: string) => Promise<string[]>) | undefined; token?: ((tenantId: string) => string | Promise<string>) | undefined }
PartnerAdapter: { appendRow: (input: { tenantId: string; connectionId: string; spreadsheet: string; sheet: string; values: string[]; idempotencyKey: string; }) => Promise<{ row: number; range?: string; values: unknown[]; }>; createRecord: (input: { tenantId: string; connectionId: string; object: string; pipeline?: string; stage?: string; title: string; owner?: string; fields: Record<string, string>; idempotencyKey: string; }) => Promise<{ id: string; url?: string; record?: Record<string, unknown>; }>; createTask: (input: { tenantId: string; connectionId: string; title: string; assignee?: string; due?: string; notes?: string; idempotencyKey: string; }) => Promise<{ id: string; url?: string; due?: string | null; }>; list?: ((input: { tenantId: string; connectionId: string; list: PartnerList; pipeline?: string; query?: string; }) => Promise<PartnerOption[]>) | undefined; poll: (input: { tenantId: string; connectionId: string; source: string; event: 'created' | 'updated' | 'deleted'; cursor?: string; }) => Promise<{ records: Array<{ key: string; record: Record<string, unknown>; previous?: Record<string, unknown>; }>; cursor: string; }> }
PartnerConformanceTest: { describe: (name: string, fn: () => void) => void; expect: (value: unknown) => Matchers; it: (name: string, fn: () => Promise<void>) => void }
PartnerUnderTest: { change: (c: { connectionId: string; source: string; event: 'created' | 'updated' | 'deleted'; key: string; record: Record<string, unknown>; }) => Promise<void> | void; partner: PartnerAdapter }
RoutedPartnerOptions: { partnerOf: (tenantId: string, connectionId: string) => string | undefined | Promise<string | undefined>; partners: Record<string, PartnerAdapter> }
describePartnerConformance: (name: string, create: () => Promise<PartnerUnderTest> | PartnerUnderTest, t: PartnerConformanceTest) => void
httpPartner: (o: HttpPartnerOptions) => PartnerAdapter
routedPartner: (o: RoutedPartnerOptions) => PartnerAdapter
```

</details>

## `@kraftwizard/workflow-core/sandbox`

9 exports.

| Export | Kind |
|---|---|
| `CODE_STEP` | const |
| `CodeSandbox` | type |
| `CodeStepOptions` | interface |
| `SandboxOptions` | interface |
| `SandboxOutcome` | type |
| `SandboxResult` | type |
| `codeStep` | function |
| `createCodeSandbox` | function |
| `nodeHasPermissionModel` | function |

<details><summary>Signatures</summary>

```ts
CODE_STEP: StepManifest
CodeSandbox: { run: (code: string, input: unknown, limits?: { timeoutMs?: number; }) => Promise<SandboxResult>; }
CodeStepOptions: { enabledFor?: ((tenantId: string) => boolean | Promise<boolean>) | undefined }
SandboxOptions: { concurrency?: number | undefined; maxBytes?: number | undefined; maxTimeoutMs?: number | undefined; memoryMb?: number | undefined; nodeFlags?: string[] | undefined; runner?: string | undefined }
SandboxOutcome: { ok: true; value: string; } | { ok: false; error: { name: string; message: string; }; }
SandboxResult: SandboxOutcome & { ms: number; }
codeStep: (sandbox: CodeSandbox, o?: CodeStepOptions) => StepHandler
createCodeSandbox: (o?: SandboxOptions) => { run: (code: string, input: unknown, limits?: { timeoutMs?: number; }) => Promise<SandboxResult>; }
nodeHasPermissionModel: (version?: string) => boolean
```

</details>

## `@kraftwizard/workflow-core/steps`

30 exports.

| Export | Kind |
|---|---|
| `BuiltInHandlerOptions` | interface |
| `ConnectionTestResult` | interface |
| `FakePartner` | class |
| `FetchLike` | type |
| `GuardOptions` | interface |
| `HttpOptions` | interface |
| `MailMessage` | interface |
| `MailTransport` | interface |
| `PartnerAdapter` | interface |
| `PartnerList` | type |
| `PartnerOption` | interface |
| `aiClassify` | function |
| `aiExtract` | function |
| `aiSummarize` | function |
| `applyAuth` | function |
| `builtInHandlers` | function |
| `emailSend` | function |
| `escapeHtml` | const |
| `guardUrl` | function |
| `guardedFetch` | function |
| `httpRequest` | function |
| `isPrivateAddress` | function |
| `jsonBody` | function |
| `partnerHandlers` | function |
| `partnerOptions` | function |
| `pinnedFetch` | function |
| `pollRecordTrigger` | function |
| `retryAfterMs` | function |
| `slackMessage` | function |
| `testConnection` | function |

<details><summary>Signatures</summary>

```ts
BuiltInHandlerOptions: { allowHost?: ((host: string) => boolean) | undefined; blockHost?: ((host: string) => boolean) | undefined; fetch?: FetchLike | undefined; httpsOnly?: boolean | undefined; mail?: MailTransport | undefined; maxRedirects?: number | undefined; maxResponseBytes?: number | undefined; partner?: PartnerAdapter | undefined; resolveHost?: ((host: string) => Promise<string[]>) | undefined }
ConnectionTestResult: { message: string; needsReauth?: boolean | undefined; ok: boolean; status?: number | undefined }
FakePartner: new () { appendRow: (i: Parameters<PartnerAdapter['appendRow']>[0]) => Promise<{ row: number; range: string; values: string[]; }>; changes: { source: string; event: string; key: string; record: Record<string, unknown>; }[]; createRecord: (i: Parameters<PartnerAdapter['createRecord']>[0]) => Promise<{ id: string; url: string; record: { id: string; object: string; title: string; stage: string | undefined; pipeline: string | undefined; owner: string | undefined; }; }>; createTask: (i: Parameters<PartnerAdapter['createTask']>[0]) => Promise<{ id: string; url: string; due: string | null; }>; list: (i: Parameters<NonNullable<PartnerAdapter['list']>>[0]) => Promise<PartnerOption[]>; lists: { pipelines: PartnerOption[]; stages: Record<string, PartnerOption[]>; files: PartnerOption[]; sources: PartnerOption[]; }; poll: (i: Parameters<PartnerAdapter['poll']>[0]) => Promise<{ records: { key: string; record: Record<string, unknown>; }[]; cursor: string; }>; records: Record<string, unknown>[]; rows: Record<string, unknown[][]>; tasks: Record<string, unknown>[] }
FetchLike: (url: string, init: RequestInit) => Promise<Response>
GuardOptions: { allowHost?: ((host: string) => boolean) | undefined; blockHost?: ((host: string) => boolean) | undefined; httpsOnly?: boolean | undefined; resolveHost?: ((host: string) => Promise<string[]>) | undefined }
HttpOptions: { allowHost?: ((host: string) => boolean) | undefined; blockHost?: ((host: string) => boolean) | undefined; fetch?: FetchLike | undefined; httpsOnly?: boolean | undefined; maxRedirects?: number | undefined; maxResponseBytes?: number | undefined; resolveHost?: ((host: string) => Promise<string[]>) | undefined }
MailMessage: { bcc?: string[] | undefined; cc: string[]; fromName?: string | undefined; html: string; idempotencyKey: string; replyTo?: string | undefined; subject: string; text: string; to: string[] }
MailTransport: { send: (message: MailMessage, context: { tenantId: string; runId: string; }) => Promise<{ messageId: string; accepted?: string[]; rejected?: string[]; }> }
PartnerAdapter: { appendRow: (input: { tenantId: string; connectionId: string; spreadsheet: string; sheet: string; values: string[]; idempotencyKey: string; }) => Promise<{ row: number; range?: string; values: unknown[]; }>; createRecord: (input: { tenantId: string; connectionId: string; object: string; pipeline?: string; stage?: string; title: string; owner?: string; fields: Record<string, string>; idempotencyKey: string; }) => Promise<{ id: string; url?: string; record?: Record<string, unknown>; }>; createTask: (input: { tenantId: string; connectionId: string; title: string; assignee?: string; due?: string; notes?: string; idempotencyKey: string; }) => Promise<{ id: string; url?: string; due?: string | null; }>; list?: ((input: { tenantId: string; connectionId: string; list: PartnerList; pipeline?: string; query?: string; }) => Promise<PartnerOption[]>) | undefined; poll: (input: { tenantId: string; connectionId: string; source: string; event: 'created' | 'updated' | 'deleted'; cursor?: string; }) => Promise<{ records: Array<{ key: string; record: Record<string, unknown>; previous?: Record<string, unknown>; }>; cursor: string; }> }
PartnerList: 'crm.pipelines' | 'crm.stages' | 'sheets.files' | 'sources'
PartnerOption: { label: string; value: string }
aiClassify: (o?: HttpOptions) => StepHandler
aiExtract: (o?: HttpOptions) => StepHandler
aiSummarize: (o?: HttpOptions) => StepHandler
applyAuth: (conn: Connection, url: URL, headers: Headers) => void
builtInHandlers: (o?: BuiltInHandlerOptions) => Record<string, StepHandler>
emailSend: (transport: MailTransport) => StepHandler
escapeHtml: (s: string) => string
guardUrl: (url: URL, o?: GuardOptions) => Promise<void>
guardedFetch: (url: URL, init: RequestInit, o: HttpOptions) => Promise<Response>
httpRequest: (o?: HttpOptions) => StepHandler
isPrivateAddress: (address: string) => boolean
jsonBody: (ctx: StepContext, raw: string) => string
partnerHandlers: (partner: PartnerAdapter) => Record<string, StepHandler>
partnerOptions: (partner: PartnerAdapter, o: { tenantId: string; source: string; connection?: string; settings?: Record<string, unknown>; query?: string; }) => Promise<PartnerOption[]>
pinnedFetch: (o: GuardOptions) => FetchLike
pollRecordTrigger: (runtime: Pick<ReturnType<typeof createRuntime>, 'startDetailed'>, partner: PartnerAdapter, o: { tenantId: string; definition: unknown; cursor?: string; start?: Omit<StartOptions, 'tenantId' | 'idempotencyKey'>; }) => Promise<{ started: RunRecord[]; cursor: string; }>
retryAfterMs: (header: string | null, now?: number) => number | undefined
slackMessage: (o?: HttpOptions) => StepHandler
testConnection: (manifest: ConnectionManifest, connection: Connection, o?: HttpOptions) => Promise<ConnectionTestResult>
```

</details>

## `@kraftwizard/workflow-core/postgres`

13 exports.

| Export | Kind |
|---|---|
| `MigrateOptions` | interface |
| `PgClient` | interface |
| `PgPool` | interface |
| `PgQueryable` | interface |
| `PgResult` | interface |
| `PostgresAdapterOptions` | interface |
| `PostgresStorageOptions` | interface |
| `SCHEMA_SQL` | function |
| `migrate` | function |
| `postgresAdapters` | function |
| `postgresInboundLimiter` | function |
| `postgresQueue` | function |
| `postgresStorage` | function |

<details><summary>Signatures</summary>

```ts
MigrateOptions: { lockTimeoutMs?: number | undefined; rowLevelSecurity?: boolean | undefined; schema?: string | undefined; systemRole?: string | undefined }
PgClient: { query: (text: string, values?: unknown[]) => Promise<PgResult>; release: (err?: Error | boolean) => void }
PgPool: { connect?: (() => Promise<PgClient>) | undefined; query: (text: string, values?: unknown[]) => Promise<PgResult> }
PgQueryable: { query: (text: string, values?: unknown[]) => Promise<PgResult> }
PgResult: { rowCount: number | null; rows: unknown[] }
PostgresAdapterOptions: { clock?: Clock | undefined; rowLevelSecurity?: boolean | undefined; schema?: string | undefined }
PostgresStorageOptions: { clock?: Clock | undefined; onCreateRun?: CreateRunHook<PgQueryable> | undefined; rowLevelSecurity?: boolean | undefined; schema?: string | undefined }
SCHEMA_SQL: (schema?: string) => string
migrate: (pool: PgPool, options?: MigrateOptions) => Promise<void>
postgresAdapters: (pool: PgPool, options?: PostgresStorageOptions) => { storage: StorageAdapter; queue: QueueAdapter; }
postgresInboundLimiter: (pool: PgPool, options: PostgresAdapterOptions & { perMinute: PerMinute; }) => InboundLimit
postgresQueue: (pool: PgPool, options?: PostgresAdapterOptions) => QueueAdapter
postgresStorage: (pool: PgPool, options?: PostgresStorageOptions & { queue?: QueueAdapter; }) => StorageAdapter
```

</details>

## `@kraftwizard/workflow-core/webhooks`

15 exports.

| Export | Kind |
|---|---|
| `ExpressLikeRequest` | interface |
| `ExpressLikeResponse` | interface |
| `FastifyLikeReply` | interface |
| `FastifyLikeRequest` | interface |
| `WebhookHandle` | type |
| `WebhookRoute` | interface |
| `expressWebhook` | function |
| `fastifyWebhook` | function |
| `fetchWebhook` | function |
| `fromExpressRequest` | function |
| `fromFastifyRequest` | function |
| `fromFetchRequest` | function |
| `sendExpress` | function |
| `sendFastify` | function |
| `toFetchResponse` | function |

<details><summary>Signatures</summary>

```ts
ExpressLikeRequest: { body?: unknown; headers: NodeHeaders; method?: string | undefined; query?: unknown; rawBody?: unknown }
ExpressLikeResponse: { json: (body: unknown) => unknown; setHeader: (name: string, value: string) => unknown; status: (code: number) => unknown }
FastifyLikeReply: { code: (statusCode: number) => unknown; header: (name: string, value: string) => unknown; send: (payload: unknown) => unknown }
FastifyLikeRequest: { body?: unknown; headers: NodeHeaders; method: string; query?: unknown; rawBody?: unknown }
WebhookHandle: (req: WebhookRequest) => Promise<WebhookResponse>
WebhookRoute: { tenantId: string; workflowId: string }
expressWebhook: <R extends ExpressLikeRequest>(handle: WebhookHandle, route: Router<R>) => (req: R, res: ExpressLikeResponse, next?: (err?: unknown) => void) => Promise<void>
fastifyWebhook: <R extends FastifyLikeRequest>(handle: WebhookHandle, route: Router<R>) => (req: R, reply: FastifyLikeReply) => Promise<unknown>
fetchWebhook: (handle: WebhookHandle, route: Router<Request>) => (request: Request) => Promise<Response>
fromExpressRequest: (req: ExpressLikeRequest, route: WebhookRoute) => WebhookRequest | null
fromFastifyRequest: (req: FastifyLikeRequest, route: WebhookRoute) => WebhookRequest | null
fromFetchRequest: (request: Request, route: WebhookRoute) => Promise<WebhookRequest>
sendExpress: (res: ExpressLikeResponse, answer: WebhookResponse) => void
sendFastify: (reply: FastifyLikeReply, answer: WebhookResponse) => unknown
toFetchResponse: (res: WebhookResponse) => Response
```

</details>

## `@kraftwizard/workflow-core/testing`

11 exports.

| Export | Kind |
|---|---|
| `AdapterPair` | interface |
| `ConformanceTest` | interface |
| `FakeClock` | class |
| `TestRuntimeOptions` | interface |
| `createTestRuntime` | function |
| `describeCreateRunConformance` | function |
| `describeDurabilityConformance` | function |
| `describeQueueConformance` | function |
| `describeStorageConformance` | function |
| `fakeCredentials` | function |
| `memoryGit` | function |

<details><summary>Signatures</summary>

```ts
AdapterPair: { queue: QueueAdapter; storage: StorageAdapter }
ConformanceTest: { describe: (name: string, fn: () => void) => void; expect: (value: unknown) => Matchers; it: (name: string, fn: () => Promise<void>) => void }
FakeClock: new (start: string | number | Date | undefined) { advance: (ms: number) => void; now: () => number; set: (to: Date | string | number) => void }
TestRuntimeOptions: { allowedSteps?: ((tenantId: string) => readonly string[] | null | Promise<readonly string[] | null>) | undefined; approvalLink?: ((info: { token: string; decision: 'approved' | 'rejected'; tenantId: string; runId: string; }) => string) | undefined; audit?: ((event: AuditEvent) => void | Promise<void>) | undefined; beforeStart?: ((info: StartInfo) => void | { hostRef?: string; } | Promise<void | { hostRef?: string; }>) | undefined; calendars?: ((tenantId: string, name: string) => BusinessCalendar | null | undefined | Promise<BusinessCalendar | null | undefined>) | undefined; checkDecision?: ((form: DecisionForm, values: unknown, decision: 'approved' | 'rejected') => { values: Record<string, unknown>; issues: DecisionIssue[]; }) | undefined; clock?: FakeClock | undefined; credentials?: CredentialsAdapter | undefined; dedupeMs?: number | undefined; deliverApproval?: ((delivery: ApprovalDelivery) => void | Promise<void>) | undefined; dontStore?: readonly string[] | ((run: { tenantId: string; workflowId: string; }) => readonly string[] | null | undefined) | undefined; env?: Record<string, unknown> | undefined; handlers?: Record<string, StepHandler> | undefined; inboundLimit?: InboundLimit | undefined; limits?: Partial<Limits> | ((tenantId: string) => Partial<Limits>) | undefined; loadWorkflow?: ((tenantId: string, workflowId: string, version: number | 'active') => WorkflowDefinition | null | undefined | Promise<WorkflowDefinition | null | undefined>) | undefined; logger?: Logger | undefined; maxDeliveries?: number | undefined; metrics?: Metrics | undefined; paused?: ((tenantId: string, workflowId: string) => boolean | Promise<boolean>) | undefined; pools?: Record<string, readonly string[]> | undefined; queue?: QueueAdapter | undefined; redactEnv?: readonly string[] | undefined; registry?: StepRegistry | undefined; samples?: Record<string, SampleHandler> | undefined; storage?: StorageAdapter | undefined; tenantConcurrency?: number | ((tenantId: string) => number) | undefined; tracer?: Tracer | undefined; workflowConcurrency?: number | ((tenantId: string, workflowId: string) => number | undefined) | undefined }
createTestRuntime: (o?: TestRuntimeOptions) => { runtime: { start: (definition: unknown, input: unknown, o: StartOptions) => Promise<RunRecord>; startDetailed: (definition: unknown, input: unknown, o: StartOptions) => Promise<{ run: RunRecord; created: boolean; }>; test: (definition: unknown, input: unknown, o: Omit<StartOptions, 'mode'> & { onEvent?: EventListener; }) => Promise<RunRecord>; continueTest: (tenantId: string, runId: string, o?: { stop?: boolean; onEvent?: EventListener; }) => Promise<RunRecord>; runTestCases: (definition: unknown, o: { tenantId: string; testMode?: TestMode; cases?: TestCase[]; }) => Promise<TestCaseResult[]>; inFlight: (tenantId: string, workflowId: string, input: unknown) => Promise<Array<{ nodeId: string; change: 'removed' | 'changed'; runs: number; versions: Array<number | null>; }>>; get: (tenantId: string, runId: string) => Promise<RunRecord | null>; list: (tenantId: string, filter?: RunFilter, page?: { cursor?: string; limit?: number; }) => Promise<Page<RunRecord>>; events: (tenantId: string, runId: string) => Promise<RunEvent[]>; cancel: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; pause: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resume: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; resumeHeld: (tenantId: string, o?: { workflowId?: string; by?: string | Actor; }) => Promise<number>; retry: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; replay: (tenantId: string, runId: string, by?: string | Actor) => Promise<RunRecord>; rerun: (tenantId: string, runId: string, o?: { definition?: unknown; by?: string | Actor; }) => Promise<RunRecord>; migrateRuns: (tenantId: string, o: { workflowId: string; to: unknown; mapping?: Record<string, string>; runIds?: readonly string[]; by?: string | Actor; }) => Promise<{ migrated: string[]; skipped: Array<{ runId: string; reason: string; }>; }>; resumeWait: (token: string, payload?: { decision?: 'approved' | 'rejected'; by?: string; comment?: string; values?: Record<string, unknown>; [key: string]: unknown; }) => Promise<RunRecord>; decide: (tenantId: string, runId: string, decision: 'approved' | 'rejected', byOrOptions?: string | Actor | { by?: string | Actor; comment?: string; values?: Record<string, unknown>; nodeId?: string; override?: boolean; }, commentArg?: string) => Promise<RunRecord>; skip: (tenantId: string, runId: string, o: { output: unknown; port?: string; by?: string | Actor; }) => Promise<RunRecord>; exportRun: (tenantId: string, runId: string, o?: { sensitive?: readonly string[]; }) => Promise<RunExport>; emit: (type: string, payload: Record<string, unknown>, o: { tenantId: string; idempotencyKey?: string; }) => Promise<{ started: RunRecord[]; resumed: string[]; }>; activate: (input: unknown, o: { tenantId: string; missed?: 'once' | 'all' | 'skip'; by?: string | Actor; }) => Promise<Activation>; deactivate: (tenantId: string, workflowId: string, by?: string | Actor) => Promise<void>; runSchedules: (o?: { batch?: number; concurrency?: number; maxBatches?: number; }) => Promise<number>; sweep: (o?: { quietMs?: number; limit?: number; }) => Promise<number>; prune: (o?: { batch?: number; maxBatches?: number; }) => Promise<{ counters: number; claims: number; blobs: number; }>; pruneRuns: (o: { olderThan: number | string | Date | ((tenantId: string) => number | null | undefined); tenantId?: string | readonly string[]; batch?: number; by?: string | Actor; }) => Promise<number>; observe: (o?: { limit?: number; }) => Promise<void>; drain: (o?: { maxJobs?: number; schedules?: boolean; pool?: string; }) => Promise<number>; work: (o?: { concurrency?: number; pollMs?: number; leaseMs?: number; scheduleEveryMs?: number; sweepEveryMs?: number; metricsEveryMs?: number; pruneEveryMs?: number; pool?: string; }) => { stop(so?: { deadlineMs?: number; }): Promise<void>; readonly inflight: number; }; usage: (tenantId: string, o?: { from?: string; to?: string; }) => Promise<{ production: number; test: number; replays: number; }>; health: () => Promise<{ ok: boolean; queue: { due: number; delayed: number; leased: number; oldestDueMs: number | null; expiredLeases: number; }; warnings: { code: 'sweep.stale' | 'sweep.unsupported'; message: string; }[]; }>; liveness: () => { ok: boolean; workers: number; stalledMs: number; }; readiness: (o?: { timeoutMs?: number; }) => Promise<{ ok: boolean; checks: Record<'storage' | 'queue', { ok: boolean; ms: number; error?: string; }>; }>; inbound: (r: InboundRequest) => Promise<void>; webhooks: (o?: Omit<WebhookHandlerOptions, 'runtime' | 'storage'>) => (req: WebhookRequest) => Promise<WebhookResponse>; deleteRuns: (tenantId: string, filter?: RunFilter, by?: string | Actor) => Promise<number>; eraseSubject: (tenantId: string, subject: string, by?: string | Actor) => Promise<number>; exportTenant: (tenantId: string, by?: string | Actor) => Promise<TenantExport>; deleteTenant: (tenantId: string, by?: string | Actor) => Promise<void>; on: (type: RunEventType | '*', fn: EventListener) => () => void; registry: StepRegistry; }; clock: FakeClock; storage: MemoryStorage; queue: MemoryQueue; approvals: ApprovalDelivery[]; tokenFor(nodeId: string, approver?: string): string; settle(horizonMs?: number): Promise<void>; }
describeCreateRunConformance: (name: string, create: (clock: Clock, onCreateRun: CreateRunHook<unknown>) => Promise<AdapterPair> | AdapterPair, t: ConformanceTest) => void
describeDurabilityConformance: (name: string, create: (clock: Clock) => Promise<AdapterPair> | AdapterPair, t: ConformanceTest) => void
describeQueueConformance: (name: string, create: (clock: Clock) => Promise<QueueAdapter> | QueueAdapter, t: ConformanceTest) => void
describeStorageConformance: (name: string, create: (clock: Clock) => Promise<StorageAdapter> | StorageAdapter, t: ConformanceTest) => void
fakeCredentials: (data: { secrets?: Record<string, Record<string, string>>; connections?: Record<string, Connection[]>; refresh?: (tenantId: string, connectionId: string) => Connection | Promise<Connection>; }) => CredentialsAdapter & { reauth: Array<{ tenantId: string; connectionId: string; reason: string; }>; refreshes: number; }
memoryGit: () => GitAdapter & { log: Array<{ id: string; message: string; files: string[]; }>; files: Map<string, string>; }
```

</details>
