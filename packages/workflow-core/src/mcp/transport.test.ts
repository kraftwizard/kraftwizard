/** The MCP endpoint's transport checks (G-32): `Origin` validation against DNS rebinding, and JSON bodies only. */
import { describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '../testing';
import { createMcpServer, type JsonRpcResponse } from './index';

const T = 'tenant_a';
const init = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });

function server(allowedOrigins?: Parameters<typeof createMcpServer>[0]['allowedOrigins']) {
  const h = createTestRuntime();
  const tools = vi.fn(() => []);
  const s = createMcpServer({ runtime: h.runtime, storage: h.storage, tools, ...(allowedOrigins ? { allowedOrigins } : {}) });
  const post = (headers: Record<string, string>, body = init, method = 'POST') => s.fetch(new Request('https://mcp.app.example/mcp', { method, headers, ...(method === 'POST' ? { body } : {}) }), { tenantId: T });
  return { s, post, tools };
}

describe('the MCP endpoint (G-32)', () => {
  it('answers a request with no Origin, as a server-to-server client sends it', async () => {
    const { post } = server();
    const res = await post({ 'content-type': 'application/json' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as JsonRpcResponse).result).toBeTruthy();
  });

  it('refuses every Origin by default with 403 and a JSON-RPC error without an id, before reading the body', async () => {
    const { post, tools } = server();
    for (const origin of ['https://evil.example', 'null', 'https://mcp.app.example', 'http://localhost:6274']) {
      const res = await post({ 'content-type': 'application/json', origin }, JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }));
      expect(res.status, origin).toBe(403);
      expect(await res.json()).toMatchObject({ jsonrpc: '2.0', id: null, error: { code: expect.any(Number) } });
    }
    expect(tools).not.toHaveBeenCalled();
  });

  it('refuses a DNS-rebound page whose Origin is the endpoint’s own host', async () => {
    // After rebinding, the attacker's page and the request share a host: the Host header proves nothing.
    const { post } = server(['https://console.app.example']);
    expect((await post({ 'content-type': 'application/json', origin: 'https://mcp.app.example', host: 'mcp.app.example' })).status).toBe(403);
  });

  it('answers the origins it is given, compared exactly, and refuses the rest', async () => {
    const { post } = server(['https://Console.App.Example/', 'http://localhost:6274']);
    expect((await post({ 'content-type': 'application/json', origin: 'https://console.app.example' })).status).toBe(200);
    expect((await post({ 'content-type': 'application/json', origin: 'http://localhost:6274' })).status).toBe(200);
    for (const origin of ['http://console.app.example', 'https://console.app.example:8443', 'https://console.app.example.evil.example', 'http://localhost:6275', 'null']) {
      expect((await post({ 'content-type': 'application/json', origin })).status, origin).toBe(403);
    }
    const custom = server((origin) => origin.endsWith('.tenant.example'));
    expect((await custom.post({ 'content-type': 'application/json', origin: 'https://a.tenant.example' })).status).toBe(200);
    expect((await custom.post({ 'content-type': 'application/json', origin: 'https://tenant.example.evil' })).status).toBe(403);
  });

  it('checks the Origin on every method, DELETE included', async () => {
    const { post } = server();
    expect((await post({ origin: 'https://evil.example' }, '', 'DELETE')).status).toBe(403);
    expect((await post({}, '', 'DELETE')).status).toBe(204);
  });

  it('answers 415 to a POST that isn’t application/json, so a no-preflight form or text/plain post is refused', async () => {
    const { post, tools } = server();
    for (const type of ['text/plain', 'text/plain;charset=UTF-8', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/jsonp', '']) {
      const headers: Record<string, string> = type ? { 'content-type': type } : {};
      const res = await post(headers, JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }));
      expect(res.status, type).toBe(415);
    }
    expect(tools).not.toHaveBeenCalled();
    expect((await post({ 'content-type': 'Application/JSON; charset=utf-8' })).status).toBe(200);
  });
});
