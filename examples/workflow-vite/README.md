# Workflow builder in Vite + React

The KraftWizard workflow editor, run list and run inspector in a Vite app,
with a stand-in backend that runs in the browser on `createRuntime` and the
memory adapters. No server, no database: reloading starts over.

```bash
npm run dev
```

Run it from this folder after `npm install` (and `npm run build` once) in
`sdk/`. It uses the workspace's `node_modules` and resolves
`@kraftwizard/*` to the packages' sources, so there's
nothing to install here. Open http://localhost:4190.

## Try

1. **Publish** the automation, then **Submit** the contact form on the right:
   a run starts, and Tell sales posts to the team inbox.
2. **Runs**: open the run to see the path it took, each step's input and
   output, and the timeline. Retry, cancel, pause and resume are there.
3. **Test run** in the editor dry-runs in the browser with sample outputs.
   Choose **Live test run** to run the real handlers, in test mode.
4. Switch the account to **Globex**: its plan has no Actions but its own step,
   and its role can edit and test but not publish or act on runs.
5. As Acme, add a **Slack message**: the Slack workspace field lists the account’s
   connections (with New connection, Reconnect and Test) and the Channel
   field loads from a data source.
6. Language and theme switch the editor between English and Spanish, and
   light, dark and the system setting. In English, "workflow" is renamed
   "automation" through `messages`.

## Files

| File | What it shows |
|---|---|
| `src/App.tsx` | The editor, run list and inspector, wired to the backend |
| `src/backend.ts` | Drafts with revisions and conflicts, publishing and versions, live test runs, run history and actions, approvals |
| `src/accounts.ts` | Per-account allowlists, permissions and connections |
| `src/host.ts` | The connections adapter and data sources |
| `src/steps.ts` | A step of the app's own (`app.notifyTeam`) |
| `vite.config.ts` | Aliases to the sources — in your app, `plugins: [react()]` is all you need |

A licence key goes in `VITE_KW_LICENSE_KEY`; on `localhost` none is needed.
The [embedding guide](../../packages/workflow-builder/docs/embedding.md)
explains each part.
