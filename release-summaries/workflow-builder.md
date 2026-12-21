`@kraftwizard/workflow-builder` is the embeddable React workflow editor, `<WorkflowBuilder>`, with a run list and run inspector, for workflows in the `@kraftwizard/workflow-core` format. It needs `@kraftwizard/workflow-core` and `@kraftwizard/forms-core` installed beside it as peer dependencies. Without a licence key it runs in evaluation, with a watermark on any origin but localhost; a Workflow or Suite licence removes it.

**Highlights**

- **Canvas editing:** a step library with a per-account allowlist, undo and redo, tidy layout, sticky notes and groups, and copy and paste that works across tabs.
- **Faster editing:** a command palette on ⌘/Ctrl K or `/`, saved snippets through `snippets` and `onSaveSnippet`, drag-to-map variables and code colouring.
- **Checks as you type:** template mistakes are underlined with their line and column, type mismatches are warnings, and Fix it goes to the setting at fault.
- **Co-editing:** `collab: { adapter, me }` lets several people edit one workflow, with presence and a Comments panel, over your own `CollabAdapter`.
- **AI through your own model:** pass `model` to get a Copilot panel that proposes drafts and an Explain this failure button; the editor never calls a model provider itself.
- **Host hooks:** the handle's `applyDefinition` replaces the whole workflow as one edit the person can undo, and `prepareImport`, from the React-free `./ai` entry, checks JSON on a server as the editor's import does.
- **Test runs:** dry runs in the browser, Test this step, breakpoints, and a Tests panel that saves and runs cases, with `requireTestCases` to gate publishing.
- **Versions:** Compare shows a diff against the draft, the publish dialog lists waiting runs with `inFlight`, and Promote copies a version to another environment.
- **Run screens:** `RunList` and `RunInspector` show runs and decide approvals, skip a failed step, re-run and export JSON, and the `./ops` entry adds run comparison, alert rules, insights, an audit log and role management.
- **Embedding:** `@kraftwizard/workflow-builder/element` defines `<kw-workflow-builder>`, `<kw-run-list>` and `<kw-run-inspector>` for Vue, Angular and plain JavaScript hosts, with the same props, callbacks and handle.
- **Large workflows:** at 500 steps a keystroke redraws only the step being edited, and above 100 steps only the steps in view are drawn.
- **Accessibility:** steps and connections can be selected, moved and removed from the keyboard, every control shows a focus ring, and `docs/accessibility.md` holds a draft self-assessment, not a conformance claim.
- **Licensing:** a key lists its domains exactly, with no wildcard, its subdomains when it says so, and its preview projects; a version released after its updates end stays licensed, with a console warning. The check loads after first paint, so it adds nothing up front.
- **Languages:** English and Spanish are supported, draft machine-translated packs for French, German, Brazilian Portuguese, Arabic and Hebrew are not yet supported, and right-to-left layout follows `locale` or `dir`.

**Upgrading:** this is the first published release, so there is nothing to migrate. If you tried a preview build, the details below include a migration note for each change that affects it.

The full list of changes follows.
