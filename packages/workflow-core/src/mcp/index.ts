/**
 * @kraftwizard/workflow-core/mcp — the Model Context Protocol, both
 * ways: a tenant's chosen workflows as tools an AI agent can call, and the
 * Call MCP tool step (`mcp.call`), which calls another server's tool.
 *
 * Plain JSON-RPC 2.0 over the Streamable HTTP transport, with no MCP SDK.
 * Calling a tool is an ordinary step: its server is a connection from the
 * credentials adapter, its address passes the request guard, its
 * tool can be limited by an allowlist on the connection, and the run's events
 * record it like any other step. A tool's answer is data: it never changes
 * the workflow or runs as code.
 *
 * @module
 */
import { FatalError, LimitError, RetryableError } from '../runtime/errors';
import { FINAL_STATUSES, type RunRecord, type StepHandler, type StorageAdapter } from '../runtime/types';
import type { Runtime } from '../runtime/engine';
import type { WorkflowDefinition } from '../format/types';
import { applyAuth, bodyLimit, guardedFetch, jsonBody, readBody, retryAfterMs, type HttpOptions } from '../steps-external/http';

/** The MCP revision both sides speak. */
export const MCP_PROTOCOL_VERSION = '2025-06-18';

/** A JSON-RPC 2.0 request or notification (no `id`). */
export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

/** A JSON-RPC 2.0 response. */
export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** A tool, as `tools/list` describes it. */
export interface McpTool {
  name: string;
  description?: string;
  inputSchema: Record<string, unknown>;
}

/** A tool call's result: content blocks, and the same data structured. */
export interface McpToolResult {
  content: Array<{ type: string; text?: string; [key: string]: unknown }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const ok = (id: JsonRpcResponse['id'], result: unknown): JsonRpcResponse => ({ jsonrpc: '2.0', id, result });
const fail = (id: JsonRpcResponse['id'], code: number, message: string): JsonRpcResponse => ({ jsonrpc: '2.0', id, error: { code, message } });

/* ------------------------------ workflows as tools ------------------------------ */

/** A workflow the host lets agents call, with the name and description they see. */
export interface ExposedWorkflow {
  workflowId: string;
  /** The tool's name: letters, digits, `_` and `-`, up to 64. Defaults to the workflow's name made safe. */
  name?: string;
  /** What the agent reads to decide when to call it. Defaults to the workflow's description or name. */
  description?: string;
}

/** What {@link createMcpServer} needs: the runtime and storage, and which workflows each tenant exposes. */
export interface McpServerOptions {
  runtime: Pick<Runtime, 'startDetailed'> & Partial<Pick<Runtime, 'inbound'>>;
  storage: StorageAdapter;
  /**
   * The allowlist: the workflows a tenant's agents may call. Only active
   * workflows with a Manual start are listed; anything else is never a tool.
   */
  tools(tenantId: string): readonly ExposedWorkflow[] | Promise<readonly ExposedWorkflow[]>;
  /** How long a call waits for its run to finish before answering with the run ID, in seconds. Default 30, at most 300. */
  waitSeconds?: number;
  /** How often a waiting call checks on its run, in ms. Default 100. */
  pollMs?: number;
  serverInfo?: { name: string; version: string };
  /**
   * The browser origins that may call the HTTP endpoint, as
   * `scheme://host[:port]`, or a function that decides. A request with an
   * `Origin` header that isn't allowed is refused with 403 before it is read,
   * as the MCP Streamable HTTP transport requires against DNS rebinding; one
   * without an `Origin` — a server-to-server client — is answered. By default
   * no origin is allowed. The endpoint's own origin isn't allowed unless it is
   * listed: after DNS rebinding, an attacker's page shares the endpoint's host.
   */
  allowedOrigins?: readonly string[] | ((origin: string) => boolean);
}

/** The caller of a request: the tenant whose workflows it may use. Authenticating it is the host's job. */
export interface McpRequestContext {
  tenantId: string;
}

/** An origin as browsers send it, `scheme://host[:port]` in lower case without a default port; `null` stays `null`. */
function normalOrigin(origin: string): string {
  const s = origin.trim();
  if (s === 'null') return s;
  try {
    const url = new URL(s);
    return url.origin === 'null' ? s.toLowerCase() : url.origin;
  } catch {
    return s.toLowerCase();
  }
}

/** Whether a `Content-Type` is `application/json`, parameters aside. */
const isJson = (type: string | null) => (type ?? '').split(';')[0].trim().toLowerCase() === 'application/json';

const toolName = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[^\w-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'workflow';

const inputsOf = (def: WorkflowDefinition) =>
  String(def.nodes.find((n) => n.type === 'trigger.manual')?.settings.inputs ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(l));

/**
 * An MCP server for the tenant's chosen workflows. Each becomes a
 * tool whose arguments are its Manual start's inputs; calling it starts a run
 * of the active version and answers with the run's result, or with its ID if
 * it takes longer than `waitSeconds`. Serve `handle` over any transport, or
 * `fetch` as the Streamable HTTP endpoint behind your own authentication.
 */
export function createMcpServer(o: McpServerOptions) {
  const waitMs = Math.min(Math.max(1, o.waitSeconds ?? 30), 300) * 1000;
  const allowed = typeof o.allowedOrigins === 'function' ? null : new Set((o.allowedOrigins ?? []).map(normalOrigin));
  const originAllowed = (origin: string) => (typeof o.allowedOrigins === 'function' ? o.allowedOrigins(origin) === true : allowed!.has(normalOrigin(origin)));

  async function listed(tenantId: string): Promise<Array<McpTool & { def: WorkflowDefinition }>> {
    const out: Array<McpTool & { def: WorkflowDefinition }> = [];
    const taken = new Set<string>();
    for (const w of await o.tools(tenantId)) {
      const activation = await o.storage.getActivation(tenantId, w.workflowId);
      const def = activation && (await o.storage.getDefinition(tenantId, activation.definitionHash));
      if (!def || !def.nodes.some((n) => n.type === 'trigger.manual')) continue;
      let name = toolName(w.name ?? def.name ?? def.id);
      for (let i = 2; taken.has(name); i++) name = `${toolName(w.name ?? def.name ?? def.id).slice(0, 60)}_${i}`;
      taken.add(name);
      const inputs = inputsOf(def);
      out.push({
        name,
        description: w.description ?? def.description ?? def.name,
        inputSchema: {
          type: 'object',
          properties: Object.fromEntries(inputs.map((i) => [i, { type: ['string', 'number', 'boolean'] }])),
          additionalProperties: false,
        },
        def,
      });
    }
    return out;
  }

  async function call(tenantId: string, params: Record<string, unknown>): Promise<McpToolResult | JsonRpcResponse['error']> {
    const tool = (await listed(tenantId)).find((t) => t.name === params.name);
    if (!tool) return { code: -32602, message: `No tool named ${JSON.stringify(params.name)}` };
    const args = params.arguments ?? {};
    if (!isObject(args)) return { code: -32602, message: 'The arguments must be an object' };
    const inputs = inputsOf(tool.def);
    const extra = Object.keys(args).filter((k) => !inputs.includes(k));
    if (extra.length) return { code: -32602, message: `Unknown arguments: ${extra.join(', ')}` };
    const bad = Object.entries(args).filter(([, v]) => v !== null && !['string', 'number', 'boolean'].includes(typeof v));
    if (bad.length) return { code: -32602, message: `Arguments must be text, numbers or yes/no: ${bad.map(([k]) => k).join(', ')}` };
    try {
      await o.runtime.inbound?.({ tenantId, kind: 'start', workflowId: tool.def.id });
    } catch (e) {
      if ((e as { retryAfterSeconds?: number }).retryAfterSeconds === undefined) throw e;
      return { content: [{ type: 'text', text: 'Too many runs started; try again later.' }], isError: true };
    }
    const { run } = await o.runtime.startDetailed(tool.def, args, { tenantId });
    return answer(tenantId, run.id);
  }

  /** Waits for the run, then answers with the last step's output, its failure, or its ID if it's still going. */
  async function answer(tenantId: string, runId: string): Promise<McpToolResult> {
    const end = Date.now() + waitMs;
    for (;;) {
      const run: RunRecord | undefined = (await o.storage.getRun(tenantId, runId))?.run;
      if (run && FINAL_STATUSES.includes(run.status)) {
        if (run.status !== 'succeeded') {
          const data = { runId, status: run.status, error: run.error ? { code: run.error.code, message: run.error.message } : undefined };
          return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError: true };
        }
        const last = Object.entries(run.steps)
          .filter(([, s]) => s.status === 'succeeded')
          .sort(([, a], [, b]) => String(a.attempts.at(-1)?.endedAt ?? '').localeCompare(String(b.attempts.at(-1)?.endedAt ?? '')))
          .at(-1)?.[1];
        const output = last?.outputRef ? JSON.parse((await o.storage.getBlob(tenantId, last.outputRef)) ?? 'null') : (last?.output ?? null);
        const data = { runId, status: run.status, output };
        return { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data };
      }
      if (Date.now() >= end) {
        const data = { runId, status: run?.status ?? 'queued' };
        return { content: [{ type: 'text', text: JSON.stringify({ ...data, note: 'The run is still going; it will finish without you.' }) }], structuredContent: data };
      }
      await new Promise((r) => setTimeout(r, Math.max(1, Math.min(o.pollMs ?? 100, end - Date.now()))));
    }
  }

  /** Answers one JSON-RPC message; `null` for a notification. */
  async function handle(message: unknown, context: McpRequestContext): Promise<JsonRpcResponse | null> {
    if (!isObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') return fail(null, -32600, 'Not a JSON-RPC 2.0 request');
    const id = (message.id ?? null) as JsonRpcResponse['id'];
    const notification = !('id' in message);
    const params = isObject(message.params) ? message.params : {};
    switch (message.method) {
      case 'initialize':
        return ok(id, {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: o.serverInfo ?? { name: 'kraftwizard-workflows', version: '1' },
        });
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return null;
      case 'ping':
        return ok(id, {});
      case 'tools/list':
        return ok(id, { tools: (await listed(context.tenantId)).map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
      case 'tools/call': {
        const r = await call(context.tenantId, params);
        return r && 'content' in r ? ok(id, r) : fail(id, r?.code ?? -32603, r?.message ?? 'The call failed');
      }
      default:
        return notification ? null : fail(id, -32601, `No method ${message.method}`);
    }
  }

  /**
   * The Streamable HTTP endpoint: POST a message, get JSON back. Authenticate
   * the request and pass its tenant. A request from an origin that isn't in
   * `allowedOrigins` gets 403, and a POST whose body isn't `application/json`
   * gets 415, so a browser can't reach it with a no-preflight request.
   */
  async function fetchHandler(request: Request, context: McpRequestContext): Promise<Response> {
    const origin = request.headers.get('origin');
    if (origin !== null && !originAllowed(origin)) return Response.json(fail(null, -32600, 'This origin may not call the server'), { status: 403 });
    if (request.method === 'DELETE') return new Response(null, { status: 204 });
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST, DELETE' } });
    if (!isJson(request.headers.get('content-type'))) return Response.json(fail(null, -32600, 'Send the message as application/json'), { status: 415, headers: { accept: 'application/json' } });
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(fail(null, -32700, 'The body isn’t JSON'), { status: 400 });
    }
    const messages = Array.isArray(body) ? body : [body];
    const replies = (await Promise.all(messages.map((m) => handle(m, context)))).filter((r): r is JsonRpcResponse => r !== null);
    if (!replies.length) return new Response(null, { status: 202 });
    return Response.json(Array.isArray(body) ? replies : replies[0], { headers: { 'mcp-session-id': request.headers.get('mcp-session-id') ?? globalThis.crypto.randomUUID() } });
  }

  return { handle, fetch: fetchHandler };
}

/* ------------------------------ Call MCP tool step ------------------------------ */

/** Reads the JSON-RPC answer to `id` from a JSON body or an event stream, up to `max` bytes. */
async function rpcAnswer(res: Response, id: number, max: number): Promise<JsonRpcResponse | undefined> {
  const type = res.headers.get('content-type') ?? '';
  const text = await readBody(res, max);
  const messages: unknown[] = [];
  if (type.includes('text/event-stream')) {
    for (const event of text.split(/\r?\n\r?\n/)) {
      const data = event
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data) messages.push(...[JSON.parse(data)].flat());
    }
  } else if (text) messages.push(...[JSON.parse(text)].flat());
  return messages.find((m): m is JsonRpcResponse => isObject(m) && m.id === id) as JsonRpcResponse | undefined;
}

/**
 * The handler for `mcp.call`: calls a tool on the MCP server of the
 * step's connection — `data.url` for its endpoint, `auth` for its token, and
 * an optional `data.tools` list as an allowlist — and returns the tool's
 * content as the step's output. A tool that reports an error fails the step.
 */
export function mcpCall(o: HttpOptions = {}): StepHandler {
  return async (ctx) => {
    const connectionId = String(ctx.settings.connection ?? '');
    const conn = await ctx.connection(connectionId);
    const tool = String(ctx.settings.tool ?? '').trim();
    const allowed = Array.isArray(conn.data?.tools) ? (conn.data.tools as unknown[]).map(String) : null;
    if (allowed && !allowed.includes(tool)) throw new FatalError(`The connection doesn’t allow the tool ${tool}`, { code: 'mcp.notAllowed' });
    if (typeof conn.data?.url !== 'string') throw new FatalError('The connection has no server URL', { code: 'mcp.url' });
    const url = new URL(conn.data.url);
    const raw = jsonBody(ctx, String(ctx.raw.arguments ?? ''));
    let args: unknown = {};
    try {
      args = raw ? JSON.parse(raw) : {};
    } catch {
      throw new FatalError('The arguments aren’t a JSON object', { code: 'mcp.arguments' });
    }
    if (!isObject(args)) throw new FatalError('The arguments aren’t a JSON object', { code: 'mcp.arguments' });

    let session: string | null = null;
    let seq = 0;
    const post = async (message: Omit<JsonRpcRequest, 'jsonrpc'>) => {
      const headers = new Headers({ 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': MCP_PROTOCOL_VERSION });
      if (session) headers.set('mcp-session-id', session);
      const target = new URL(url);
      applyAuth(conn, target, headers);
      const res = await guardedFetch(target, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...message }), signal: ctx.signal }, o);
      if (res.status === 401 || res.status === 403) {
        await ctx.needsReauth(connectionId, String(res.status));
        throw new FatalError('The MCP server refused the connection — reconnect it', { code: 'mcp.auth' });
      }
      if (res.status === 429 || res.status >= 500) throw new RetryableError(`The MCP server answered ${res.status}`, { code: 'mcp.unavailable', retryAfterMs: retryAfterMs(res.headers.get('retry-after')) });
      if (res.status >= 400) throw new FatalError(`The MCP server answered ${res.status}`, { code: `mcp.${res.status}` });
      session = res.headers.get('mcp-session-id') ?? session;
      return res;
    };
    const request = async (method: string, params: Record<string, unknown>) => {
      const id = ++seq;
      const res = await post({ id, method, params });
      const answer = await rpcAnswer(res, id, bodyLimit(o, ctx)).catch((e) => {
        if (e instanceof LimitError) throw e;
        return undefined;
      });
      if (!answer) throw new RetryableError(`The MCP server didn’t answer ${method}`, { code: 'mcp.protocol' });
      if (answer.error) throw new FatalError(`The MCP server refused ${method}: ${answer.error.message}`, { code: 'mcp.error' });
      return answer.result;
    };

    await request('initialize', { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: 'kraftwizard-workflows', version: '1' } });
    await (await post({ method: 'notifications/initialized' })).body?.cancel();
    const result = (await request('tools/call', { name: tool, arguments: args })) as McpToolResult | undefined;
    const content = Array.isArray(result?.content) ? result.content : [];
    const text = content
      .filter((c) => c.type === 'text' && typeof c.text === 'string')
      .map((c) => c.text)
      .join('\n');
    if (result?.isError) throw new FatalError(`The tool ${tool} reported an error: ${text.slice(0, 500) || 'no details'}`, { code: 'mcp.tool' });
    return { output: { text, content, structured: isObject(result?.structuredContent) ? result.structuredContent : null } };
  };
}
