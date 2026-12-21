---
'@kraftwizard/workflow-builder': patch
---

The editor's half of the runtime's new features, and run errors in every language.

- **Run errors by their code.** The run list, the run inspector, the test run log and a step's Input / Output show run and step errors by their code, `err.<code>` (or `err.<prefix>.*` for codes such as `http.404`), in all seven languages, with the details the message gives; where the message says more, it stays beside the translation and on hover. A code with no string shows its message. The strings load with the first run screen, apart from the language packs. `MessageKey` takes `err.<code>` keys, for your own steps' codes.
- **A Manual start's input form** is the test input dialog, drawn by the form renderer, in place of the JSON box; a test run with no input yet starts with answers that pass it.
- **App events:** an `events` setting lists `registry.events()` when you pass no `events` data source.
- **Typed outputs:** autocomplete and the type checks read `outputOf(registry, type, settings)`, so Transform data's keys, a Manual start's form fields and an App event's payload are listed with their types.
- **Switch:** a field editor for condition cases (each a label, every or any, and its conditions), and the Switch's settings shown by its mode.
- **End:** a connection drawn out of a step with no outputs, the error one included, is refused with a message.
- **Re-auth:** a connection that needs re-authorising is flagged on every step `connectionUses(definition)` names, a connection setting without a kind included.
- **New connection dialog:** with `connections.create` and no flow of your own, New connection opens a dialog drawn from `AUTH_SCHEMES` and `BUILT_IN_CONNECTIONS`; `create` gets a `NewConnection` (`type`, `auth`, `label`, `values`, `reconnect`), and the step stores only the ID.
- **Held runs:** a run the pause switch holds (`run.held`) shows as Held, as do the IDs in `RunListPage.held`, for runs from an older runtime, and the timeline says Held by the pause switch for a `run.paused` event with `by: 'switch'`.
- **Imports:** a definition with errors shows them in the Import dialog and loads only on Import anyway.
- **Fix it** goes to the setting the runtime names on the error (`field`), from the test run log and from a step's Input / Output.
- **Newer expression functions:** autocomplete offers `get`, `first`, `default`, `json` and the time-zone date functions with their signatures, and any function after `|`. A step named after one hides it in its workflow, so it isn't suggested there and calling it is underlined. New step IDs never take a function's name.
- The licence check loads after first paint, which leaves room up front. A check that can't load shows the editor as unlicensed.

Migrating: an end-to-end test that imports a definition with errors now has to click Import anyway. Nothing else changes for a host.
