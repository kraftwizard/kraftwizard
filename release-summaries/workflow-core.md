`@kraftwizard/workflow-core` is the MIT-licensed workflow format, runtime, built-in steps and Postgres adapters that run your users' workflows in your own backend. This first release gives you everything needed to store, check and run workflows durably, with only Postgres to self-host.

**Highlights**

- **Format and validation:** a JSON workflow format with `validate()` and stable issue codes, `migrate()`, a JSON Schema at `@kraftwizard/workflow-core/schema.json`, and a `requires` list so a runtime refuses features it doesn't know.
- **Conditions read values as forms do:** `is empty` holds for text of only spaces and for a list of only blank values. If you tried a preview build, this is a behaviour change: see the details below.
- **Versions and environments:** `diffDefinitions()`, `runtime.inFlight()`, `runtime.migrateRuns()` and `runtime.rerun()` handle new versions, and `promote()` and the `./git` entry move definitions between environments and Git.
- **Runtime:** `createRuntime()` runs a step at a time with durable state, retries with backoff, timeouts, single-use resume tokens, schedules in time zones and an error path.
- **Durability:** a transactional outbox, a sweeper (`runtime.sweep()`), lease handling and a `maxDeliveries` limit keep a crash from stranding a run or running a step twice.
- **Flow logic:** parallel branches with Merge joins, a Repeat step (`logic.while`), a Run workflow step (`flow.subworkflow`), error outputs on any step and per-workflow throttle, debounce, batch and priority in `settings.flow`.
- **Approvals:** Request approval takes several `approvers`, a `rule`, reminders, escalation and a decision `form`, and business calendars count timeouts in working hours or days.
- **Postgres:** `@kraftwizard/workflow-core/postgres` gives `postgresAdapters`, an idempotent `migrate()`, fair queuing across tenants and optional row-level security.
- **Steps and connections:** server-only built-in steps in `./steps`, MCP both ways in `./mcp`, connector partners in `./partners` and Fetch, Express and Fastify adapters in `./webhooks`.
- **Run code:** the `./sandbox` entry runs custom code in QuickJS compiled to WebAssembly, in its own Node process with no network or files, and stays off until the host's `enabledFor` turns it on.
- **Security:** the outbound request guard pins DNS and refuses private addresses, secrets are redacted and usable only whole, and `inboundLimit` rate-limits webhooks, tokens, decisions and events per tenant.
- **Tenancy and operations:** `usage()` metering, `runtime.eraseSubject()`, tenant export and deletion, an `audit` option, dedicated worker `pools`, health checks and the `./ops` entry for alerts, insights, event streaming and external secret managers.
- **Testing:** `./testing` gives `createTestRuntime`, conformance suites for your own adapters, and saved test cases with breakpoints through `runtime.runTestCases()`.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.
