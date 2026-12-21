# The KraftWizard workflow format — spec v0

Status: **draft v0**, 27 October 2026. It describes definitions with `"schemaVersion": 1`. Freezing the spec before the licence goes on sale makes it spec v1 without changing `schemaVersion`; after that, the format only grows, and every change that isn't purely additive ships a migration.

| File | What it covers |
|---|---|
| [format.md](format.md) | The definition: workflow, steps, connections, settings, IDs, versions and what `validate()` checks |
| [expressions.md](expressions.md) | `{{ }}` templates, the expression grammar, pipes, functions and the data a step can read |
| [steps.md](steps.md) | The 31 built-in steps: settings and outputs (generated from the manifests) |
| [runs.md](runs.md) | Runs: states, the run record, the version on every run, suspend and resume, events |
| [reserved.md](reserved.md) | Slots reserved for later features, and how today's validator treats them |
| [../schema.json](../schema.json) | The format as JSON Schema (draft 2020-12) |
| [fixtures/](fixtures/) | Valid and invalid definitions, and format-0 inputs that `migrate()` upgrades; CI checks all of them |

The code is the reference implementation: `migrate()` and `validate()` in `@kraftwizard/workflow-core`. Where this text and the code disagree, the fixtures decide, and one of the two is fixed.

## Words used here

- **Definition** — one workflow as JSON, what a host stores.
- **Step** (a *node* in the JSON) — one unit of work, of a registered *type* such as `http.request`.
- **Connection** (an *edge*) — from one step's output (its *port*) to the next step. Not to be confused with an *app connection*, the stored credentials a step uses.
- **Manifest** — a step type's description: settings, outputs, ports.
- **Host** — the app that embeds the editor and runs the runtime.
- **Run** — one execution of one version of a definition.
