# MCP: workflows as tools, and tools as steps

`@kraftwizard/workflow-core/mcp` speaks the [Model Context
Protocol](https://modelcontextprotocol.io) both ways: your tenants'
chosen workflows become tools an AI agent can call, and the **Call MCP tool**
step calls a tool on another MCP server. It is plain JSON-RPC over the
Streamable HTTP transport, with no SDK, and nothing in it calls a model.

## Workflows as tools

`createMcpServer()` turns the workflows you allow into tools. Each must be
active and start with **Manual start**; its inputs become the tool's
arguments. A call starts a run of the active version, waits up to
`waitSeconds` for it to finish, and answers with the output of the last step
that ran, a tool error if the run failed, or the run's ID if it is still going.

```ts
import { createMcpServer } from '@kraftwizard/workflow-core/mcp';

const mcp = createMcpServer({
  runtime,
  storage,
  // The allowlist: only these workflows are tools, per tenant.
  tools: async (tenantId) => [{ workflowId: 'wf_lookup_customer', name: 'lookup_customer', description: 'Finds a customer by email' }],
  waitSeconds: 30,
  // Browser origins that may call the endpoint. Server-to-server clients send no Origin and need no entry.
  allowedOrigins: ['https://console.example.com'],
});

// Behind your own authentication: you decide which tenant a caller acts for.
export async function POST(request: Request): Promise<Response> {
  const tenantId = request.headers.get('x-tenant-id') ?? '';
  if (!tenantId) return new Response(null, { status: 401 });
  return mcp.fetch(request, { tenantId });
}
```

`mcp.handle(message, { tenantId })` answers one JSON-RPC message if you serve
another transport, such as stdio.

What keeps it safe:

- **Nothing is a tool unless you list it.** Workflows that aren't active, or
  don't start by hand, are never listed, even if you name them.
- **Arguments are checked:** only the Manual start's inputs, and only text,
  numbers or yes/no. Anything else is refused before a run starts.
- **Runs are ordinary runs:** the tenant's inbound limit (`kind: "start"`),
  quotas, allowed steps, credentials and run events all apply, and the run
  shows in the run list like any other.
- **Authentication is yours.** The server trusts the `tenantId` you pass.
- **Browsers are kept out unless you let them in.** As the MCP
  Streamable HTTP transport requires against DNS rebinding, `mcp.fetch`
  checks the `Origin` header on every request, before reading it: one that
  isn't in `allowedOrigins` gets 403 with a JSON-RPC error and no `id`. A
  request without an `Origin` — an agent's server, a CLI — is answered. By
  default no origin is allowed. List each origin as `scheme://host[:port]`;
  they are compared exactly, after lower-casing and dropping a default port,
  or pass a function `(origin) => boolean`. The endpoint's own origin isn't
  allowed unless you list it, because after DNS rebinding an attacker's page
  has the endpoint's host too. `null` (sandboxed frames, `file://`) is
  refused unless listed. A local server should also listen on 127.0.0.1
  only.
- **JSON bodies only.** A POST whose `Content-Type` isn't
  `application/json` (parameters such as `charset` aside) gets 415, so a
  page can't reach the endpoint with a form or `text/plain` post, which a
  browser sends without a CORS preflight.

## The Call MCP tool step

`mcp.call` calls a tool on the MCP server of its connection. Register its
handler with the others:

```ts
import { createRuntime, MemoryStorage, MemoryQueue } from '@kraftwizard/workflow-core';
import { builtInHandlers, type GuardOptions } from '@kraftwizard/workflow-core/steps';
import { mcpCall } from '@kraftwizard/workflow-core/mcp';

// The default fetch resolves each name and connects only to the public address it checked.
const guard: GuardOptions = { blockHost: (host) => host.endsWith('.corp.example') };

export const app = createRuntime({
  storage: new MemoryStorage(),
  queue: new MemoryQueue(),
  credentials,
  handlers: { ...builtInHandlers(guard), 'mcp.call': mcpCall(guard) },
});
```

Its connection, from your credentials adapter, has `type: "mcp"`, the server's
endpoint in `data.url`, and its token in `auth`. Add `data.tools`, a list of
tool names, to allow only those:

```json
{ "id": "conn_helpdesk_mcp", "type": "mcp", "auth": { "kind": "bearer", "token": "…" }, "data": { "url": "https://helpdesk.example.com/mcp", "tools": ["search_tickets"] } }
```

The step's settings are the connection, the tool's name and its arguments, a
JSON object whose `{{ }}` values are JSON-encoded so they can't add fields.
Its output is `text` (the text content, joined), `content` (every block) and
`structured` (the tool's structured result, or null).

Like every step that calls out:

- The server's address passes the request guard: private and cloud-metadata
  addresses are refused, and `allowHost` / `blockHost` apply.
- A 401 or 403 flags the connection for reconnecting; a 429 or 5xx
  is retried; a tool that reports an error fails the step with its message.
- The tool's answer is data. It goes into the run's output like any step's,
  and never changes the workflow, calls anything or runs as code.

A definition with the step requires the `mcpTools` feature, so a runtime from
before it refuses the definition instead of running it wrongly.
