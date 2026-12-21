# Approval inbox with email links

An expense claim waits for one of two managers. Each gets an email with
Approve and Reject links of their own, and the request is in their inbox
with its decision form, drawn by the MIT form renderer (`@kraftwizard/forms-core`
and `@kraftwizard/forms-components`). The inbox is built from the runtime's approval
events alone.

```bash
npm run dev
```

Run it from this folder after `npm install` (and `npm run build` once) in
`sdk/`. The API runs inside Vite's dev server, on `createRuntime` and the
memory adapters, so reloading the server starts over. Open
http://localhost:4193.

## Try

1. As **Ada**, submit a claim under **Claims**.
2. Sign in as **Max**: it's in his **Inbox**, with the decision form.
   Approving needs the amount and a cost centre; rejecting, a note. The
   server checks both and puts its answer on the fields.
3. Or open **Mail** as Max or Lee, and follow a link. The page shows the
   request and decides nothing until it's confirmed — mail scanners follow
   links — and the decision is recorded as that link's approver, whoever is
   signed in.
4. As **Fin**, from finance, every request is in the inbox: Fin isn't an
   approver, so deciding is an override, and the audit log says so. Ada
   can't decide at all.
5. A request nobody decides expires after 48 hours, and Ada is told.

## Files

| File | What it shows |
|---|---|
| `server/backend.ts` | `deliverApproval` with a token per approver, `approvalLink`, a fake mail transport, the inbox from `approval.*` events, `decide()` with `override`, `resumeWait()`, `checkDecision` |
| `server/routes.ts` | Request → Response, with a check for each permission: who may submit, decide, or decide for others; the link routes need no session |
| `server/workflow.ts` | The workflow, the claim form and the decision form |
| `server/people.ts` | Who is signed in, and what each may do |
| `src/DecisionForm.tsx` | A decision form in `<KraftForm>`, with Approve and Reject and the server's issues on the fields |
| `src/Decide.tsx` | The page a link opens; the token stays in the address's fragment |
| `vite.config.ts` | Aliases to the sources, and the API as dev-server middleware |

In your app, mount `createRoutes(…).handle` in your own server, replace
`fakeMail()` with your mail transport (SMTP or a provider: see
[sending email](../../packages/workflow-core/docs/email.md)), and keep the
inbox in your own tables.
