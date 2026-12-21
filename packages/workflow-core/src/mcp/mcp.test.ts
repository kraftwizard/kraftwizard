import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime, fakeCredentials } from '../testing';
import { builtInHandlers, type FetchLike } from '../steps-external';
import type { Connection } from '../runtime/types';
import type { WorkflowDefinition } from '../format/types';
import { featuresUsed, validate } from '../index';
import { createMcpServer, mcpCall, MCP_PROTOCOL_VERSION, type JsonRpcResponse } from './index';

const T = 'tenant_a';

/** A lookup workflow an agent may call: a Manual start with two inputs, then a Set variable. */
const lookup = (id = 'wf_lookup', name = 'Look up a customer!'): WorkflowDefinition => ({
  id,
  schemaVersion: 1,
  name,
  description: 'Finds a customer by email',
  nodes: [
    { id: 'start', type: 'trigger.manual', settings: { inputs: 'email\nlimit' } },
    { id: 'found', type: 'util.set', settings: { name: 'customer', value: 'Customer {{start.email}}' } },
  ],
  edges: [{ id: 'e1', from: 'start', to: 'found' }],
});

async function serverFor(exposed: string[], opts: { failing?: boolean } = {}) {
  const h = createTestRuntime();
  await h.runtime.activate(lookup(), { tenantId: T });
  await h.runtime.activate({ ...lookup('wf_hidden', 'Hidden'), description: 'Not for agents' }, { tenantId: T });
  if (opts.failing) {
    await h.runtime.activate(
      {
        ...lookup('wf_fails', 'Always fails'),
        nodes: [lookup().nodes[0], { id: 'boom', type: 'flow.end', settings: { status: 'failed', message: 'No such customer' } }],
        edges: [{ id: 'e1', from: 'start', to: 'boom' }],
      },
      { tenantId: T }
    );
  }
  const server = createMcpServer({ runtime: h.runtime, storage: h.storage, tools: () => exposed.map((workflowId) => ({ workflowId })), pollMs: 5, waitSeconds: 5 });
  /** A call, with the runtime's workers running alongside it as they would in production. */
  const call = async (message: object) => {
    const answer = server.handle({ jsonrpc: '2.0', ...message }, { tenantId: T });
    for (let i = 0; i < 20; i++) {
      await h.runtime.drain();
      await new Promise((r) => setTimeout(r, 5));
    }
    return (await answer) as JsonRpcResponse;
  };
  return { h, server, call };
}

describe('workflows as MCP tools (AI-06)', () => {
  it('lists only the workflows on the allowlist that are active and start by hand', async () => {
    const { call } = await serverFor(['wf_lookup', 'wf_missing']);
    const init = await call({ id: 1, method: 'initialize', params: { protocolVersion: MCP_PROTOCOL_VERSION } });
    expect(init.result).toMatchObject({ protocolVersion: MCP_PROTOCOL_VERSION, capabilities: { tools: {} } });
    const list = await call({ id: 2, method: 'tools/list' });
    expect(list.result).toEqual({
      tools: [
        {
          name: 'Look_up_a_customer',
          description: 'Finds a customer by email',
          inputSchema: { type: 'object', properties: { email: { type: ['string', 'number', 'boolean'] }, limit: { type: ['string', 'number', 'boolean'] } }, additionalProperties: false },
        },
      ],
    });
  });

  it('runs the active version for a call and answers with its result', async () => {
    const { call } = await serverFor(['wf_lookup']);
    const r = await call({ id: 3, method: 'tools/call', params: { name: 'Look_up_a_customer', arguments: { email: 'ada@acme.com' } } });
    expect(r.error).toBeUndefined();
    const result = r.result as { content: Array<{ text: string }>; structuredContent: { status: string; output: unknown }; isError?: boolean };
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ status: 'succeeded', output: { name: 'customer', value: 'Customer ada@acme.com' } });
    expect(JSON.parse(result.content[0].text).runId).toMatch(/^run_/);
  });

  it('refuses a workflow off the allowlist, unknown arguments and values that aren’t simple', async () => {
    const { call } = await serverFor(['wf_lookup']);
    expect((await call({ id: 4, method: 'tools/call', params: { name: 'Hidden', arguments: {} } })).error?.code).toBe(-32602);
    expect((await call({ id: 5, method: 'tools/call', params: { name: 'Look_up_a_customer', arguments: { email: 'a', admin: true } } })).error?.message).toContain('admin');
    expect((await call({ id: 6, method: 'tools/call', params: { name: 'Look_up_a_customer', arguments: { email: { $ne: '' } } } })).error?.code).toBe(-32602);
    expect((await call({ id: 7, method: 'nope' })).error?.code).toBe(-32601);
  });

  it('reports a failed run as a tool error', async () => {
    const { call } = await serverFor(['wf_fails'], { failing: true });
    const r = await call({ id: 8, method: 'tools/call', params: { name: 'Always_fails', arguments: { email: 'x' } } });
    expect(r.result).toMatchObject({ isError: true, structuredContent: { status: 'failed' } });
  });

  it('serves the Streamable HTTP transport', async () => {
    const { server } = await serverFor(['wf_lookup']);
    const post = (body: unknown) => server.fetch(new Request('https://app.example/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), { tenantId: T });
    const init = await post({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    expect(init.headers.get('mcp-session-id')).toBeTruthy();
    expect(((await init.json()) as JsonRpcResponse).result).toBeTruthy();
    expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
    expect((await server.fetch(new Request('https://app.example/mcp'), { tenantId: T })).status).toBe(405);
    expect((await server.fetch(new Request('https://app.example/mcp', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' }), { tenantId: T })).status).toBe(400);
  });
});

describe('the Call MCP tool step (AI-06)', () => {
  const step = (args = '{ "query": "{{start.q}}", "limit": 2 }', tool = 'search'): WorkflowDefinition => ({
    id: 'wf_call',
    schemaVersion: 1,
    name: 'Call',
    nodes: [
      { id: 'start', type: 'trigger.manual', settings: { inputs: 'q' } },
      { id: 'tool', type: 'mcp.call', settings: { connection: 'conn_mcp', tool, arguments: args } },
    ],
    edges: [{ id: 'e1', from: 'start', to: 'tool' }],
  });

  /** A fake MCP server behind `fetch`, answering tools/call with whatever `tool` returns. */
  function fakeServer(tool: (args: Record<string, unknown>) => unknown, o: { stream?: boolean; status?: number } = {}) {
    const calls: Array<{ method: string; headers: Headers; params?: unknown }> = [];
    const fetch: FetchLike = async (_url, init) => {
      const msg = JSON.parse(String(init.body)) as { id?: number; method: string; params?: { arguments: Record<string, unknown> } };
      const headers = new Headers(init.headers);
      calls.push({ method: msg.method, headers, params: msg.params });
      if (o.status) return new Response('', { status: o.status });
      if (msg.id === undefined) return new Response(null, { status: 202 });
      const result = msg.method === 'initialize' ? { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: { tools: {} }, serverInfo: { name: 'fake', version: '1' } } : tool(msg.params!.arguments);
      const reply = JSON.stringify({ jsonrpc: '2.0', id: msg.id, result });
      return o.stream
        ? new Response(`event: message\ndata: ${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/progress', params: {} })}\n\nevent: message\ndata: ${reply}\n\n`, { headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 's1' } })
        : new Response(reply, { headers: { 'content-type': 'application/json', 'mcp-session-id': 's1' } });
    };
    return { fetch, calls };
  }

  async function runStep(fetch: FetchLike, conn: Partial<Connection> = {}, def = step()) {
    const credentials = fakeCredentials({ connections: { [T]: [{ id: 'conn_mcp', type: 'mcp', auth: { kind: 'bearer', token: 'mcp-token-1' }, data: { url: 'https://mcp.example.com/mcp' }, ...conn }] } });
    const reauth = vi.spyOn(credentials, 'needsReauth');
    const h = createTestRuntime({ handlers: { ...builtInHandlers(), 'mcp.call': mcpCall({ fetch }) }, credentials });
    const r = await h.runtime.start(def, { q: 'refund "now", please' }, { tenantId: T });
    await h.settle();
    return { run: (await h.runtime.get(T, r.id))!, reauth };
  }

  it('is a feature older runtimes refuse, and validates', () => {
    expect(featuresUsed(step())).toEqual(['mcpTools']);
    expect(validate({ ...step(), requires: ['mcpTools'] }).issues.filter((i) => i.level === 'error')).toEqual([]);
  });

  it('calls the tool with the connection’s token, JSON-encoding values into the arguments', async () => {
    const server = fakeServer((args) => ({ content: [{ type: 'text', text: `found 2 for ${String(args.query)}` }], structuredContent: { ids: [1, 2] } }));
    const { run } = await runStep(server.fetch);
    expect(run.status).toBe('succeeded');
    expect(run.steps.tool.output).toEqual({ text: 'found 2 for refund "now", please', content: [{ type: 'text', text: 'found 2 for refund "now", please' }], structured: { ids: [1, 2] } });
    expect(server.calls.map((c) => c.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
    expect(server.calls[2].params).toEqual({ name: 'search', arguments: { query: 'refund "now", please', limit: 2 } });
    expect(server.calls.every((c) => c.headers.get('authorization') === 'Bearer mcp-token-1')).toBe(true);
    // The session the server gave carries on.
    expect(server.calls[2].headers.get('mcp-session-id')).toBe('s1');
  });

  it('reads an answer sent as an event stream', async () => {
    const { run } = await runStep(fakeServer(() => ({ content: [{ type: 'text', text: 'ok' }] }), { stream: true }).fetch);
    expect(run.steps.tool.output).toMatchObject({ text: 'ok', structured: null });
  });

  it('keeps to the connection’s tool allowlist', async () => {
    const server = fakeServer(() => ({ content: [] }));
    const { run } = await runStep(server.fetch, { data: { url: 'https://mcp.example.com/mcp', tools: ['lookup'] } });
    expect(run.status).toBe('failed');
    expect(run.steps.tool.attempts.at(-1)?.error?.code).toBe('mcp.notAllowed');
    expect(server.calls).toEqual([]);
  });

  it('refuses a private address, as every outbound step does (TRU-09)', async () => {
    const server = fakeServer(() => ({ content: [] }));
    const { run } = await runStep(server.fetch, { data: { url: 'http://169.254.169.254/mcp' } });
    expect(run.status).toBe('failed');
    expect(server.calls).toEqual([]);
  });

  it('stops reading an answer at the response limit instead of buffering it (G-05)', async () => {
    const MB = 1024 * 1024;
    let sent = 0;
    // 200 MB of spaces, a megabyte at a time, as the server makes them.
    const big = () => new Response(new ReadableStream({ pull: (c) => (sent >= 200 * MB ? c.close() : (sent += MB, c.enqueue(new Uint8Array(MB).fill(32)))) }), { headers: { 'content-type': 'application/json' } });
    const credentials = fakeCredentials({ connections: { [T]: [{ id: 'conn_mcp', type: 'mcp', auth: { kind: 'bearer', token: 't' }, data: { url: 'https://mcp.example.com/mcp' } }] } });
    const h = createTestRuntime({ handlers: { 'mcp.call': mcpCall({ fetch: async () => big(), maxResponseBytes: 2 * MB }) }, credentials });
    const r = await h.runtime.start(step(), { q: 'x' }, { tenantId: T });
    await h.settle();
    const run = (await h.runtime.get(T, r.id))!;
    expect(run.steps.tool.attempts.at(-1)?.error?.code).toBe('limit.response');
    expect(sent).toBeLessThanOrEqual(4 * MB);
  });

  it('fails the step when the tool reports an error, and flags a refused connection', async () => {
    const failing = await runStep(fakeServer(() => ({ content: [{ type: 'text', text: 'quota exceeded' }], isError: true })).fetch);
    expect(failing.run.steps.tool.attempts.at(-1)?.error).toMatchObject({ code: 'mcp.tool', message: expect.stringContaining('quota exceeded') });
    const refused = await runStep(fakeServer(() => ({}), { status: 401 }).fetch);
    expect(refused.run.steps.tool.attempts.at(-1)?.error?.code).toBe('mcp.auth');
    expect(refused.reauth).toHaveBeenCalledWith(T, 'conn_mcp', '401');
  });

  it('calls a KraftWizard MCP server end to end', async () => {
    const { h: host, server } = await serverFor(['wf_lookup']);
    // The other side's workers, so its runs finish while the step waits.
    const working = setInterval(() => void host.runtime.drain(), 5);
    try {
      const fetch: FetchLike = (url, init) => server.fetch(new Request(url, init), { tenantId: T });
      const { run } = await runStep(fetch, {}, step('{ "email": "{{start.q}}" }', 'Look_up_a_customer'));
      expect(run.status).toBe('succeeded');
      expect((run.steps.tool.output as { structured: { output: unknown } }).structured.output).toEqual({ name: 'customer', value: 'Customer refund "now", please' });
    } finally {
      clearInterval(working);
    }
  });
});
