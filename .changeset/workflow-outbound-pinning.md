---
'@kraftwizard/workflow-core': minor
---

The request guard now resolves names and pins the connection by default. Without a host `fetch`, every outbound call — the HTTP, Slack, AI and Call MCP tool steps, `httpPartner`, `httpSink`, `datadogSink`, `splunkSink` and `vaultSecrets` — connects through Node's `http`/`https` with a lookup that refuses private addresses and hands the socket only the address it checked, so DNS rebinding has no window; `resolveHost` replaces Node's resolver, and a host that passes its own `fetch` takes over pinning. The guard also refuses trailing-dot names (`localhost.`, `metadata.google.internal.`), NAT64, 6to4, Teredo, IPv4-compatible and site-local IPv6 addresses, and wildcard-DNS names such as `*.nip.io` and `*.sslip.io`. **Breaking:** the log sinks and `vaultSecrets` were unguarded; they now take `allowHost`, `blockHost` and `resolveHost`, and a Vault or log intake on a private network needs `allowHost` (or your own `fetch`).

A redirect to another origin — host, scheme or port — keeps only `accept`, `accept-language` and `user-agent` (and `content-type` when the body is kept), so `x-api-key`, cookies and other credentials no longer follow it. Slack, AI, MCP and `httpPartner` answers are read within the response limit (the tenant's `httpResponseBytes`, or `maxResponseBytes`) and fail with `limit.response` instead of being buffered whole.
