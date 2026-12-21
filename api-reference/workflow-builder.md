# @kraftwizard/workflow-builder API reference

The KraftWizard workflow builder: an embeddable React editor, run list and run inspector for your users' workflows

Every export of every entry point, with its declaration and documentation,
generated from the published types by `npm run api:docs -- --update`. Not
published: it lives beside the packages, and CI checks it is current.

- [`@kraftwizard/workflow-builder`](#kraftwizardworkflow-builder)
- [`@kraftwizard/workflow-builder/ops`](#kraftwizardworkflow-builderops)
- [`@kraftwizard/workflow-builder/element`](#kraftwizardworkflow-builderelement)
- [`@kraftwizard/workflow-builder/ai`](#kraftwizardworkflow-builderai)
- [`@kraftwizard/workflow-builder/locales/fr`](#kraftwizardworkflow-builderlocalesfr)
- [`@kraftwizard/workflow-builder/locales/de`](#kraftwizardworkflow-builderlocalesde)
- [`@kraftwizard/workflow-builder/locales/pt-BR`](#kraftwizardworkflow-builderlocalespt-br)
- [`@kraftwizard/workflow-builder/locales/ar`](#kraftwizardworkflow-builderlocalesar)
- [`@kraftwizard/workflow-builder/locales/he`](#kraftwizardworkflow-builderlocaleshe)

## `@kraftwizard/workflow-builder`

### BuilderEventName

*type*

The names of the events `onEvent` receives (the kit's `wb.on`).

```ts
type BuilderEventName = 'change' | 'save' | 'publish' | 'select' | 'validate' | 'dirty' | 'conflict' | 'error' | 'connection:request' | 'run:start' | 'run:step' | 'run:end';
```

### CollabAdapter

*interface*

The host's transport for co-editing — a WebSocket, a realtime
service, anything that delivers a room's messages to its other members.
The editor merges edits itself; the transport only carries them. Keep
comments if they should outlast the session: they pass through as
`comment` messages. `createMemoryCollab()` is an in-page fake.

```ts
interface CollabAdapter {
    join(room: string, onMessage: (message: CollabMessage) => void): CollabConnection | Promise<CollabConnection>;
}
```

### CollabConnection

*interface*

A joined room: send a message to everyone else in it, or leave.

```ts
interface CollabConnection {
    send(message: CollabMessage): void;
    leave(): void;
}
```

### CollabMessage

*type*

What co-editors send each other through the host's `CollabAdapter`
: a hello and the state that answers it, edits, presence, leaving,
and comments. Plain JSON, so any transport carries it.

```ts
type CollabMessage = {
    type: 'hello';
    from: string;
    user: Collaborator;
} | {
    type: 'state';
    from: string;
    to: string;
    ops: CollabOp[];
    comments: WorkflowComment[];
} | {
    type: 'ops';
    from: string;
    ops: CollabOp[];
} | {
    type: 'presence';
    from: string;
    user: Collaborator;
    selection: string[];
} | {
    type: 'leave';
    from: string;
} | {
    type: 'comment';
    from: string;
    comment: WorkflowComment;
};
```

### CollabOp

*interface*

One register's new value in a live edit: a path into the definition, its value, and when, by Lamport clock.

```ts
interface CollabOp {
    path: string[];
    value?: unknown;
    clock: number;
    client: string;
}
```

### Collaborator

*interface*

Someone editing, as co-editing shows them.

```ts
interface Collaborator {
    id: string;
    name: string;
    color?: string;
}
```

### Connection

*interface*

An app connection as the editor lists it in a step's connection picker. The
credentials stay with the host.

```ts
interface Connection {
    id: string;
    label: string;
    via?: string;
    status?: 'ok' | 'needs_reauth';
}
```

### ConnectionRequest

*interface*

What `onRequestConnection` receives: the kind of connection, the
step and setting asking, and the connection to re-authorise, if that's what
was asked. Keep `stepId` and `field` through a sign-in that leaves the page
(an OAuth `state`), for `connectionReady`.

```ts
interface ConnectionRequest {
    type: string;
    stepId: string;
    field?: string;
    reconnect?: string;
    context?: HostContext;
}
```

### ConnectionsAdapter

*interface*

How the editor lists the tenant's connections of a type and asks the host to
add, reconnect or test one.

```ts
interface ConnectionsAdapter {
    list(type: string, context?: HostContext): Promise<Connection[]>;
    request?(type: string, options: {
        reconnect?: string;
        stepId?: string;
        field?: string;
        context?: HostContext;
    }): Promise<Connection | null | 'pending'>;
    create?(connection: NewConnection, context?: HostContext): Promise<Connection | null>;
    test?(connection: Connection, context?: HostContext): Promise<{
        ok: boolean;
        message?: string;
    }>;
}
```

### createMemoryCollab

*function*

A hub to share between editors on one page; each joins with the hub as its `adapter`.

```ts
function createMemoryCollab(): CollabAdapter & {
    sent: CollabMessage[];
};
```

### DataSource

*type*

Loads the options of a settings field with a `source`, such as Slack
channels, for the step's connection and settings.

```ts
type DataSource = (context: {
    connection?: string;
    settings: Record<string, unknown>;
    stepType: string;
    context?: HostContext;
}) => Promise<Option[]>;
```

### Features

*interface*

Parts of the editor a host can turn off. Each defaults to `true`.

```ts
interface Features {
    liveTestRuns: boolean;
    versions: boolean;
    templates: boolean;
    importExport: boolean;
    copyPaste: boolean;
    autoLayout: boolean;
    duplicate: boolean;
    delete: boolean;
    testRuns: boolean;
    notes: boolean;
    breakpoints: boolean;
    testCases: boolean;
    copilot: boolean;
}
```

### HostContext

*interface*

Who the editor is working for, as the host set it: every host
loader receives it, so one set of loaders can serve every tenant. The
editor only passes it on.

```ts
interface HostContext {
    tenantId?: string;
    userId?: string;
    [key: string]: unknown;
}
```

### HostIssue

*interface*

A problem the host's own `validate` rule found, shown with the builder's issues.

```ts
interface HostIssue {
    nodeId?: string;
    field?: string;
    message: string;
    level?: 'error' | 'warning';
}
```

### InFlightWarning

*interface*

A step waiting runs sit at that a new version removes or changes.

```ts
interface InFlightWarning {
    nodeId: string;
    change: 'removed' | 'changed';
    runs: number;
    versions: Array<number | null>;
}
```

### LicenseHost

*interface*

Where the page runs: its hostname and protocol, and whether in Electron. A bare hostname is an `https:` page.

```ts
interface LicenseHost {
    hostname: string;
    protocol?: string;
    electron?: boolean;
}
```

### LicenseStatus

*type*

The result of a licence check: still `checking`, `licensed` with the key's
payload, or `unlicensed` with the reason.

```ts
type LicenseStatus = {
    state: 'checking';
} | {
    state: 'licensed';
    payload: LicensePayload;
    warning?: 'updates_lapsed';
} | {
    state: 'unlicensed';
    reason: string;
};
```

### Locale

*type*

A language the builder has UI strings for. English and Spanish load with the
editor and are supported; the others are draft packs, not yet reviewed by
native speakers, that a host imports from
`@kraftwizard/workflow-builder/locales/<code>` and passes as `messages`.

```ts
type Locale = 'en' | 'es' | 'fr' | 'de' | 'pt-BR' | 'ar' | 'he';
```

### makeTranslate

*function*

A `Translate` function for a locale. A key missing from the overrides
falls back to the locale's strings, then English, then the call's fallback
or the key itself.

```ts
function makeTranslate(locale?: Locale, overrides?: Messages | Record<string, string> | null): Translate;
```

### MessageKey

*type*

A UI string's key: one the editor ships, a plural form of one, a
step's (`step.<type>`), its group's, port's or settings field's (`field.<type>.<name>`), the host's own steps' included,
or a run error's by its code (`err.<code>`).

```ts
type MessageKey = Shipped | Forms<Shipped> | `step.${string}` | `group.${string}` | `port.${string}` | `field.${string}` | `err.${string}`;
```

### Messages

*type*

UI strings by key, such as `term.workflow`. A host passes some to override the shipped ones; a key that isn't one is a type error.

```ts
type Messages = {
    [K in MessageKey]?: string;
};
```

### ModelAdapter

*type*

The host's model, as a callback.

```ts
type ModelAdapter = (request: ModelRequest) => Promise<ModelResponse>;
```

### ModelRequest

*interface*

One request to the host's model.

```ts
interface ModelRequest {
    purpose: 'copilot' | 'explain';
    system: string;
    messages: Array<{
        role: 'user' | 'assistant';
        content: string;
    }>;
    format: 'json';
    signal?: AbortSignal;
}
```

### ModelResponse

*interface*

The model's answer: its text (a JSON object, as asked), and the tokens it used if the host knows.

```ts
interface ModelResponse {
    text: string;
    tokens?: number;
}
```

### NewConnection

*interface*

What the New connection dialog gives `ConnectionsAdapter.create`.

```ts
interface NewConnection {
    type: string;
    auth: AuthSchemeId;
    label: string;
    values: Record<string, string>;
    reconnect?: string;
}
```

### Option

*interface*

One option a `DataSource` returns: the label shown and the value saved.

```ts
interface Option {
    label: string;
    value: string;
}
```

### Permissions

*interface*

What the person using the editor may do. Each defaults to `true`.

```ts
interface Permissions {
    edit: boolean;
    test: boolean;
    publish: boolean;
    actOnRuns: boolean;
    viewRuns?: boolean;
}
```

### RunActionResult

*type*

What a run action callback may return: the updated record (shown at once), or nothing.

```ts
type RunActionResult = RunRecord | void | null | undefined | Promise<RunRecord | void | null | undefined>;
```

### RunInspector

*const*

Shows one run on the canvas of the version it ran on, with each step's
status, input, output and timings. Run actions call the host's
callbacks.

```ts
const RunInspector: react.ForwardRefExoticComponent<RunInspectorProps & react.RefAttributes<RunInspectorHandle>>;
```

### RunInspectorHandle

*interface*

The imperative handle of `<RunInspector>`, through its `ref`.

```ts
interface RunInspectorHandle {
    select(stepId: string | null): void;
    setRun(record: RunRecord | null, definition?: WorkflowDefinition): void;
    fit(): void;
    exportRun(): RunExport | null;
}
```

### RunInspectorPermissions

*interface*

What the person using the run inspector may do. Each defaults to `true`.

```ts
interface RunInspectorPermissions {
    actOnRuns: boolean;
    test: boolean;
    viewRuns?: boolean;
}
```

### RunInspectorProps

*interface*

The props of `<RunInspector>`: the run and its definition, its events, and
the host's callbacks for live updates and run actions.

```ts
interface RunInspectorProps {
    run: RunRecord | null;
    definition?: WorkflowDefinition;
    events?: RunEvent[];
    stepId?: string | null;
    height?: number | string;
    theme?: 'inherit' | 'light' | 'dark';
    accent?: string | null;
    className?: string;
    licenseKey?: string;
    locale?: Locale;
    messages?: Messages;
    dir?: 'ltr' | 'rtl';
    sensitive?: string[];
    registry?: StepRegistry;
    permissions?: Partial<RunInspectorPermissions>;
    model?: ModelAdapter;
    wheel?: 'page' | 'pan';
    context?: HostContext;
    subscribe?: (runId: string, onRecord: (record: RunRecord, definition?: WorkflowDefinition) => void, context?: HostContext) => (() => void) | void;
    loadOutput?: (request: {
        runId: string;
        stepId: string;
        ref: string;
        context?: HostContext;
    }) => Promise<unknown>;
    onRetry?: (record: RunRecord) => RunActionResult;
    onSkip?: (record: RunRecord, skip: {
        output: unknown;
        port: string;
    }) => RunActionResult;
    onRerun?: (record: RunRecord) => RunActionResult;
    onCancel?: (record: RunRecord) => RunActionResult;
    onPause?: (record: RunRecord) => RunActionResult;
    onResume?: (record: RunRecord) => RunActionResult;
    onDecide?: (record: RunRecord, decision: 'approved' | 'rejected', values?: Record<string, unknown>, nodeId?: string) => RunActionResult;
    onUseInput?: (input: unknown, record: RunRecord) => void;
    onSelect?: (stepId: string | null) => void;
    onOpenRun?: (runId: string) => void;
    onError?: (error: {
        area: string;
        error: unknown;
    }) => void;
}
```

### RunList

*const*

A filterable list of runs, loaded a page at a time from the host's `load`
. Opening one calls `onOpen`.

```ts
const RunList: react.ForwardRefExoticComponent<RunListProps & react.RefAttributes<RunListHandle>>;
```

### RunListFilters

*interface*

The run list's filters: status, mode, version, trigger type and time range.

```ts
interface RunListFilters {
    status: RunListStatusFilter;
    mode: 'all' | 'production' | 'test';
    version: 'all' | number;
    trigger: 'all' | string;
    range: 'day' | 'week' | 'month' | 'ever';
}
```

### RunListHandle

*interface*

The imperative handle of `<RunList>`, through its `ref`.

```ts
interface RunListHandle {
    reload(): void;
    select(id: string | null): void;
}
```

### RunListLoadRequest

*interface*

What the run list asks the host's `load` for: one page of runs matching the filters.

```ts
interface RunListLoadRequest extends RunListFilters {
    cursor: string | null;
    context?: HostContext;
}
```

### RunListPage

*interface*

One page of runs from the host's `load`, with the cursor of the next page, if any.

```ts
interface RunListPage {
    runs: RunRecord[];
    next?: string | null;
    held?: string[];
}
```

### RunListProps

*interface*

The props of `<RunList>`: the host's `load` and `subscribe`, the starting
filters, and what to do when a run is opened.

```ts
interface RunListProps {
    load: (request: RunListLoadRequest) => Promise<RunListPage> | RunListPage;
    subscribe?: (onRecord: (record: RunRecord) => void, context?: HostContext) => (() => void) | void;
    context?: HostContext;
    permissions?: {
        viewRuns?: boolean;
    };
    onOpen?: (record: RunRecord) => void;
    selectedId?: string | null;
    filters?: Partial<RunListFilters>;
    versions?: number[];
    height?: number | string;
    theme?: 'inherit' | 'light' | 'dark';
    accent?: string | null;
    className?: string;
    locale?: Locale;
    messages?: Messages;
    dir?: 'ltr' | 'rtl';
    registry?: StepRegistry;
    onError?: (error: {
        area: string;
        error: unknown;
    }) => void;
}
```

### RunListStatusFilter

*type*

The status filter of the run list: every run, or one status.

```ts
type RunListStatusFilter = 'all' | RunStatus;
```

### SaveConflict

*interface*

What `onSave` rejects with when someone else saved first.

```ts
interface SaveConflict {
    conflict: true;
    theirs?: WorkflowDefinition;
    revision?: string | number;
    by?: string;
    at?: string;
}
```

### TestRunRequest

*interface*

What `onTestRun` receives for a live test run: the definition, the test
input, and the chosen outcomes and pinned outputs.

```ts
interface TestRunRequest {
    definition: WorkflowDefinition;
    input: unknown;
    outcomes: Record<string, string>;
    pins: Record<string, unknown>;
    mode: 'live';
    breakpoints: string[];
}
```

### ToolbarExtra

*interface*

A button the host adds to the toolbar.

```ts
interface ToolbarExtra {
    label: string;
    icon?: string;
    tip?: string;
    onClick: () => void;
}
```

### ToolbarItem

*type*

A toolbar control the host can hide.

```ts
type ToolbarItem = 'undo' | 'zoom' | 'tidy' | 'problems' | 'run' | 'more' | 'save' | 'publish';
```

### Translate

*interface*

A translate function: `t(key, vars?, fallback?)`, plus `t.n` for plurals.

```ts
interface Translate {
    (key: string, vars?: Record<string, string | number> | null, fallback?: string): string;
    n(key: string, count: number, vars?: Record<string, string | number>): string;
    locale: Locale;
}
```

### verifyLicense

*function*

Verifies a licence key: the shared check (`sdk/shared/license`), loaded
the first time. Never throws: a check that can't load is `unlicensed`.

```ts
function verifyLicense(key: string | undefined, host: string | LicenseHost, product: 'forms' | 'workflow', trust?: string | VerifyLicenseOptions): Promise<LicenseStatus>;
```

### VersionInfo

*interface*

A published version, as the host's `versions()` returns it for the Versions panel.

```ts
interface VersionInfo {
    version: number;
    by?: string;
    at?: string;
    note?: string;
    active?: boolean;
    definition: WorkflowDefinition;
}
```

### WorkflowBuilder

*const*

The embeddable workflow editor. The host owns the definition and storage: it
passes a definition in, and stores the ones `onSave` and `onPublish`
receive.

```ts
const WorkflowBuilder: react.ForwardRefExoticComponent<WorkflowBuilderProps & react.RefAttributes<WorkflowBuilderHandle>>;
```

### WorkflowBuilderHandle

*interface*

The imperative handle of `<WorkflowBuilder>`, through its `ref`: get or
replace the definition, save, publish, validate and run tests.

```ts
interface WorkflowBuilderHandle {
    getDefinition(): WorkflowDefinition;
    setDefinition(definition: WorkflowDefinition, options?: {
        silent?: boolean;
        sampleInput?: unknown;
        revision?: string | number | null;
    }): void;
    applyDefinition(definition: WorkflowDefinition): void;
    testRun(mode?: 'dry' | 'live'): Promise<RunRecord | null>;
    fit(): void;
    validate(): Array<{
        nodeId?: string;
        field?: string;
        message: string;
        level: 'error' | 'warning';
        code: string;
    }>;
    select(stepId: string | null): void;
    focus(): void;
    isDirty(): boolean;
    markSaved(revision?: string | number | null): void;
    setRevision(revision: string | number | null): void;
    save(): Promise<boolean>;
    publish(): Promise<boolean>;
    setTestInput(input: unknown): void;
    reloadVersions(): void;
    undo(): void;
    redo(): void;
    canUndo(): boolean;
    canRedo(): boolean;
    getSelection(): string[];
    getViewport(): {
        x: number;
        y: number;
        zoom: number;
    };
    setViewport(viewport: {
        x: number;
        y: number;
        zoom: number;
    }, options?: {
        duration?: number;
    }): void;
    addStep(type: string, where?: {
        after?: string;
        port?: string;
        at?: {
            x: number;
            y: number;
        };
    }): string | null;
    updateStep(id: string, patch: Partial<Pick<WorkflowNode, 'name' | 'settings' | 'disabled'>>): boolean;
    removeStep(id: string | string[]): void;
    connectionReady(result: {
        stepId: string;
        field?: string;
        connection: Connection | null;
    }): boolean;
}
```

### WorkflowBuilderProps

*interface*

The props of `<WorkflowBuilder>`: the definition, licence key,
permissions and features, and the host's callbacks for saving, publishing,
versions, test runs and connections.

```ts
interface WorkflowBuilderProps {
    definition?: WorkflowDefinition;
    licenseKey?: string;
    chrome?: 'full' | 'embedded';
    height?: number | string;
    theme?: 'inherit' | 'light' | 'dark';
    accent?: string | null;
    wheel?: 'page' | 'pan';
    className?: string;
    registry?: StepRegistry;
    allowedSteps?: readonly string[] | null;
    permissions?: Partial<Permissions>;
    readOnly?: boolean;
    features?: Partial<Features>;
    toolbar?: {
        hide?: ToolbarItem[];
        extra?: ToolbarExtra[];
    };
    locale?: Locale;
    model?: ModelAdapter;
    messages?: Messages;
    dir?: 'ltr' | 'rtl';
    sampleInput?: unknown;
    sampleLabel?: string;
    showRunPanel?: boolean;
    handlers?: Record<string, StepHandler>;
    samples?: Record<string, SampleHandler>;
    onTestRun?: (request: TestRunRequest, context: {
        onEvent: (event: RunEvent) => void;
        signal: AbortSignal;
    }) => Promise<RunRecord>;
    onSampleInputChange?: (input: unknown | null) => void;
    onContinueTestRun?: (run: RunRecord, action: 'continue' | 'stop', context: {
        onEvent: (event: RunEvent) => void;
        signal: AbortSignal;
    }) => Promise<RunRecord>;
    requireTestCases?: boolean;
    revision?: string | number | null;
    onSave?: (definition: WorkflowDefinition, context: {
        baseRevision: string | number | null;
        force: boolean;
    }) => Promise<{
        revision?: string | number;
    } | void> | void;
    saveTimeout?: number;
    onSaveError?: (error: unknown, context: {
        definition: WorkflowDefinition;
        timedOut: boolean;
    }) => void;
    onPublish?: (definition: WorkflowDefinition, context: {
        note: string;
        baseRevision: string | number | null;
    }) => Promise<{
        version?: number;
        revision?: string | number;
    } | void>;
    inFlight?: (definition: WorkflowDefinition, context?: HostContext) => Promise<InFlightWarning[]>;
    onDirtyChange?: (dirty: boolean) => void;
    onChange?: (definition: WorkflowDefinition, context: {
        source: 'user' | 'load' | 'remote';
    }) => void;
    changeDebounce?: number;
    onBeforeDelete?: (target: {
        steps: WorkflowNode[];
        edges: WorkflowEdge[];
    }) => boolean | void | Promise<boolean | void>;
    versions?: (context?: HostContext) => Promise<VersionInfo[]>;
    onRestoreVersion?: (version: VersionInfo) => void;
    onActivateVersion?: (version: VersionInfo) => Promise<void> | void;
    onDeactivateVersion?: (version: VersionInfo) => Promise<void> | void;
    environments?: Array<{
        id: string;
        label: string;
    }>;
    environment?: string;
    onPromote?: (version: VersionInfo, environment: string) => Promise<void> | void;
    templates?: WorkflowDefinition[] | ((context?: HostContext) => Promise<WorkflowDefinition[]>);
    snippets?: WorkflowSnippet[];
    onSaveSnippet?: (snippet: WorkflowSnippet) => Promise<void> | void;
    dataSources?: Record<string, DataSource>;
    formSchema?: (formId: string) => FormSchemaLike | null | undefined;
    connections?: ConnectionsAdapter;
    onRequestConnection?: (request: ConnectionRequest) => Promise<Connection | null | void | 'pending'> | Connection | null | void | 'pending';
    webhookUrl?: (info: {
        workflowId: string;
        stepId: string;
        context?: HostContext;
    }) => string | null | undefined;
    hiddenSettings?: Readonly<Record<string, readonly string[]>>;
    context?: HostContext;
    env?: Record<string, unknown>;
    secrets?: string[];
    collab?: {
        adapter: CollabAdapter;
        me: Collaborator;
        room?: string;
    };
    sensitive?: string[];
    workflowFields?: FieldDefinition[];
    validate?: (definition: WorkflowDefinition) => HostIssue[];
    onSelect?: (stepId: string | null) => void;
    onValidate?: (issues: Array<{
        nodeId?: string;
        field?: string;
        message: string;
        level: 'error' | 'warning';
        code: string;
    }>) => void;
    onError?: (error: {
        area: 'node' | 'inspector' | 'panel' | 'chunk' | (string & {});
        error: unknown;
        id?: string;
    }) => void;
    onOpenDocs?: (url: string) => void;
    onEvent?: (name: BuilderEventName, payload: unknown) => void;
}
```

### WorkflowComment

*interface*

A comment on a step, or on the workflow when `nodeId` is null.

```ts
interface WorkflowComment {
    id: string;
    nodeId: string | null;
    author: Collaborator;
    text: string;
    at: string;
    replyTo?: string;
    resolved?: boolean;
}
```

### WorkflowSnippet

*interface*

Steps saved to reuse: a selection, with its settings and the
connections between its steps. The editor makes one when someone saves a
selection and hands it to `onSaveSnippet`; the host stores it and passes
its snippets back in `snippets`. Inserting one gives its steps new IDs, as
pasting does.

```ts
interface WorkflowSnippet {
    id: string;
    name: string;
    nodes: WorkflowNode[];
    edges: WorkflowEdge[];
    schemaVersion: number;
    createdAt?: string;
}
```

## `@kraftwizard/workflow-builder/ops`

### AlertRules

*function*

Edits alert rules.

```ts
function AlertRules(p: AlertRulesProps): react.JSX.Element;
```

### AlertRulesProps

*interface*

The props of `AlertRules`.

```ts
interface AlertRulesProps extends OpsProps {
    value: AlertRule[];
    onChange: (rules: AlertRule[]) => void;
    workflows?: Array<{
        id: string;
        name: string;
    }>;
    readOnly?: boolean;
}
```

### AuditLog

*function*

Lists, filters and exports audit events.

```ts
function AuditLog(p: AuditLogProps): react.JSX.Element;
```

### AuditLogProps

*interface*

The props of `AuditLog`.

```ts
interface AuditLogProps extends OpsProps {
    load: (filter: AuditFilter, cursor: string | null) => Promise<{
        items: AuditEvent[];
        cursor?: string | null;
    }>;
    tenants?: Array<{
        id: string;
        name: string;
    }>;
}
```

### DEFAULT_ROLES

*const*

A starting set: Owner can do everything, Editor builds and tests, Operator acts on runs, Viewer only looks, runs included.

```ts
const DEFAULT_ROLES: Role[];
```

### Member

*interface*

Someone in the workspace, and their role.

```ts
interface Member {
    id: string;
    name: string;
    roleId: string;
}
```

### OpsProps

*interface*

Props every ops screen takes.

```ts
interface OpsProps {
    licenseKey?: string;
    locale?: Locale;
    messages?: Messages;
    dir?: 'ltr' | 'rtl';
    theme?: 'inherit' | 'light' | 'dark';
    className?: string;
}
```

### permissionsFor

*function*

A member's permissions, for the editor's and run inspector's `permissions` prop; none for someone unknown.

```ts
function permissionsFor(memberId: string, roles: Role[], members: Member[]): Permissions;
```

### Role

*interface*

A role: its name and permissions. Built-in roles can't be renamed or deleted.

```ts
interface Role {
    id: string;
    name: string;
    permissions: Permissions;
    builtIn?: boolean;
}
```

### RoleManager

*function*

Edits roles and who has which.

```ts
function RoleManager(p: RoleManagerProps): react.JSX.Element;
```

### RoleManagerProps

*interface*

The props of `RoleManager`.

```ts
interface RoleManagerProps extends OpsProps {
    roles: Role[];
    members: Member[];
    onChange: (next: {
        roles: Role[];
        members: Member[];
    }) => void;
    readOnly?: boolean;
}
```

### RunCompare

*function*

Two runs side by side, their differences highlighted.

```ts
function RunCompare(p: RunCompareProps): react.JSX.Element;
```

### RunCompareProps

*interface*

The props of `RunCompare`.

```ts
interface RunCompareProps extends OpsProps {
    a: RunRecord;
    b: RunRecord;
    definition?: WorkflowDefinition | null;
}
```

### WorkflowInsights

*function*

Success rates, durations and volumes per workflow.

```ts
function WorkflowInsights(p: WorkflowInsightsProps): react.JSX.Element;
```

### WorkflowInsightsProps

*interface*

The props of `WorkflowInsights`.

```ts
interface WorkflowInsightsProps extends OpsProps {
    data: Insights;
    names?: Record<string, string>;
    onOpenWorkflow?: (workflowId: string) => void;
}
```

## `@kraftwizard/workflow-builder/element`

### DefineOptions

*interface*

Options for `defineWorkflowElements`.

```ts
interface DefineOptions {
    prefix?: string;
}
```

### defineWorkflowElements

*function*

Registers the elements. Safe to call more than once, and on the server,
where it does nothing. Returns the tag names.

```ts
function defineWorkflowElements(options?: DefineOptions): {
    builder: string;
    runList: string;
    runInspector: string;
};
```

### ELEMENT_EVENTS

*const*

The DOM event each callback prop also fires, e.g. `onSave` → `kw-save`.

```ts
const ELEMENT_EVENTS: Readonly<Record<'builder' | 'runList' | 'runInspector', readonly string[]>>;
```

### eventName

*const*

`onSampleInputChange` → `kw-sample-input-change`.

```ts
const eventName: (prop: string) => string;
```

### RunInspectorElement

*type*

`<kw-run-inspector>`: every `RunInspector` prop as a property, and its handle's methods.

```ts
type RunInspectorElement = HTMLElement & Omit<Partial<RunInspectorProps>, 'className' | 'dir'> & RunInspectorHandle;
```

### RunListElement

*type*

`<kw-run-list>`: every `RunList` prop as a property, and its handle's methods.

```ts
type RunListElement = HTMLElement & Omit<Partial<RunListProps>, 'className' | 'dir'> & RunListHandle;
```

### WorkflowBuilderElement

*type*

`<kw-workflow-builder>`: every `WorkflowBuilder` prop as a property, and its handle's methods.

```ts
type WorkflowBuilderElement = HTMLElement & Omit<Partial<WorkflowBuilderProps>, 'className' | 'dir' | 'validate'> & Omit<WorkflowBuilderHandle, 'focus' | 'validate'> & {
    validate: WorkflowBuilderHandle['validate'] & WorkflowBuilderProps['validate'];
};
```

## `@kraftwizard/workflow-builder/ai`

### createFakeModel

*function*

A deterministic model for tests, demos and playgrounds: no network, no key.
Give it the answers to return in order (objects are sent as JSON), or a
function of the request. After the last scripted answer it repeats it.

```ts
function createFakeModel(script: Array<object | string> | ((request: ModelRequest) => object | string)): FakeModel;
```

### explainContext

*function*

The redacted account of a failed run the model is given.

```ts
function explainContext(run: RunRecord, def: WorkflowDefinition, registry: StepRegistry): ExplainContext;
```

### ExplainContext

*interface*

What the model gets about a run: no data values, only their shapes.

```ts
interface ExplainContext {
    workflow: {
        steps: Array<{
            id: string;
            type: string;
            label: string;
        }>;
        connections: string[];
    };
    failedStep: {
        id: string;
        type: string;
        label: string;
        settings: Record<string, unknown>;
        attempts: number;
        error: {
            code: string;
            message: string;
        };
    } | null;
    runError: {
        code: string;
        message: string;
    } | null;
    ran: Array<{
        id: string;
        status: string;
    }>;
    shapes: Record<string, unknown>;
}
```

### Explanation

*interface*

What the model said: the cause, the fix, and the step to look at.

```ts
interface Explanation {
    cause: string;
    fix: string;
    stepId: string | null;
}
```

### FakeModel

*type*

A `ModelAdapter` that answers from a script, and the requests it was sent.

```ts
type FakeModel = ModelAdapter & {
    requests: ModelRequest[];
};
```

### ModelAdapter

*type*

The host's model, as a callback.

```ts
type ModelAdapter = (request: ModelRequest) => Promise<ModelResponse>;
```

### ModelRequest

*interface*

One request to the host's model.

```ts
interface ModelRequest {
    purpose: 'copilot' | 'explain';
    system: string;
    messages: Array<{
        role: 'user' | 'assistant';
        content: string;
    }>;
    format: 'json';
    signal?: AbortSignal;
}
```

### ModelResponse

*interface*

The model's answer: its text (a JSON object, as asked), and the tokens it used if the host knows.

```ts
interface ModelResponse {
    text: string;
    tokens?: number;
}
```

### Prepared

*interface*

A definition ready to load, with what preparing it changed, left out or found wrong.

```ts
interface Prepared {
    definition: WorkflowDefinition;
    changes: string[];
    refused: string[];
    issues: ValidationIssue[];
}
```

### prepareImport

*function*

Turns pasted JSON into a definition to load: migrated to the current
format, without steps this account may not use (and their connections),
keeping the current workflow's ID, version and host metadata.
Throws with a message for the person when it can't.

```ts
function prepareImport(json: string, o: {
    registry: StepRegistry;
    allowed: Set<string> | null;
    current: WorkflowDefinition;
}): Prepared;
```

### scrub

*function*

An error message with emails, URLs, long numbers, tokens and quoted values
masked. Linear in the message's length: each pattern that scans a
run of characters starts only where the run does, so a long run without a
match is read once, not once from every position in it.

```ts
function scrub(message: string): string;
```

### shapeOf

*function*

A value's shape: types and keys only, never its contents.

```ts
function shapeOf(v: unknown, depth?: number): unknown;
```

## `@kraftwizard/workflow-builder/locales/fr`

### default

*const*

French UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="fr"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const default: Messages;
```

### fr

*const*

French UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="fr"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const fr: Messages;
```

## `@kraftwizard/workflow-builder/locales/de`

### de

*const*

German UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="de"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const de: Messages;
```

### default

*const*

German UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="de"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const default: Messages;
```

## `@kraftwizard/workflow-builder/locales/pt-BR`

### default

*const*

Brazilian Portuguese UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="pt-BR"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const default: Messages;
```

### ptBR

*const*

Brazilian Portuguese UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="pt-BR"`.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const ptBR: Messages;
```

## `@kraftwizard/workflow-builder/locales/ar`

### ar

*const*

Arabic UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="ar"`. The layout turns right to left.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const ar: Messages;
```

### default

*const*

Arabic UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="ar"`. The layout turns right to left.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const default: Messages;
```

## `@kraftwizard/workflow-builder/locales/he`

### default

*const*

Hebrew UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="he"`. The layout turns right to left.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const default: Messages;
```

### he

*const*

Hebrew UI strings for the editor, run screens and ops screens.
Pass as `messages` with `locale="he"`. The layout turns right to left.

Draft: machine-translated and not yet reviewed by a native speaker, so not
yet supported.

```ts
const he: Messages;
```
