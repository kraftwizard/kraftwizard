---
'@kraftwizard/workflow-core': minor
---

MCP, both ways, in a new entry, `@kraftwizard/workflow-core/mcp`. `createMcpServer()` makes the workflows a host allows into tools an AI agent can call: only active workflows with a Manual start, whose inputs become checked arguments; a call starts an ordinary run and answers with its result. The new Call MCP tool step (`mcp.call`, feature `mcpTools`) calls a tool on another MCP server through a `mcp` connection from the credentials adapter, with the request guard, an optional tool allowlist on the connection, retries and reconnect flags like every outbound step; the tool's answer is data only. Plain JSON-RPC over Streamable HTTP, no SDK. New guide: docs/mcp.md.
