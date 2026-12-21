# Workflow builder in Next.js, for every account

The KraftWizard workflow editor in a multi-tenant Next.js App Router app.
Route handlers save drafts, publish versions, stream live test runs, list
runs, act on them, keep each account's app connections and take signed
webhooks, all on `createRuntime`. Two accounts on different plans show what
changes per account: the steps their plan includes, what their role may do,
and how they connect apps. A worker loop (`runtime.work()`) starts once per
server process.

```bash
npm run dev
```

Run it from this folder after `npm install` (and `npm run build` once) in
`sdk/`. It uses the workspace's `node_modules` and resolves
`@kraftwizard/*` to the packages' sources, so there's
nothing to install here. Open http://localhost:4191.

## Try

1. **Publish** the workflow. Publishing makes the version active, which turns
   its webhook route on.
2. In another terminal, `npm run webhook` sends a signed delivery (Standard
   Webhooks, HMAC-SHA256) to `/api/hooks/acme/wf_leads`. It answers `202`
   with the run ID; the worker runs it.
3. **Runs**: the run list polls for new runs; open one to inspect it.
4. **Test run → Live test run** runs the editor's current draft on the
   server, in test mode, and streams its events back as it goes.
5. Add **Post to chat**. Its Chat workspace field lists Acme's connections;
   the old workspace is flagged for reconnecting. New connection runs Acme's
   own sign-in (`onRequestConnection`).
6. Switch the **Account** to Globex. Its Starter plan has no approvals, its
   editor role can't publish or act on runs, and New connection opens the
   editor's own dialog (`connections.create`) for an API key, which stays on
   the server. Globex never sees Acme's connections, and a run of Globex's
   can't use one by its ID.

## Files

| File | What it shows |
|---|---|
| `app/page.tsx` | A server component: loads the draft, renders the client screen |
| `app/automation-screen.tsx` | `'use client'`: the editor, run list and inspector |
| `app/api/**/route.ts` | Route handlers; each forwards to `lib/routes.ts` |
| `lib/routes.ts` | Request → Response: permissions, the editor's `context` checked against the session, status codes, the NDJSON test-run stream, connections, the webhook |
| `lib/backend.ts` | Drafts, revisions and conflicts, versions and activation, test runs, run history and actions, the chat step |
| `lib/connections.ts` | Each account's connections with their secrets, what the picker lists, and the runtime's `credentials` |
| `lib/server.ts` | The runtime as a module singleton, and its worker loop |
| `lib/api.ts` | The browser's calls to the routes |
| `lib/account.ts` | The signed-in account: tenant, allowlist, permissions, connection flow |
| `next.config.mjs` | Aliases to the sources — in your app, `{}` is all you need |

Everything is in memory and lost on restart. In production, use
`postgresStorage(pool)` and `postgresQueue(pool)` from
`@kraftwizard/workflow-core/postgres`, keep drafts and versions in your own
tables, and run workers in their own process.

Environment: `NEXT_PUBLIC_KW_LICENSE_KEY` (not needed on `localhost`) and
`KW_WEBHOOK_SECRET` (the webhook secret; a development one is built in).
The [embedding guide](../../packages/workflow-builder/docs/embedding.md)
explains each part.
