/**
 * Connection manifests (CON-03) and connection tests (CON-04): every scheme
 * has the fields the editor shows, and a type's test call checks a
 * connection on the server, through the outbound guard.
 */
import { describe, expect, it } from 'vitest';
import { AUTH_SCHEMES, BUILT_IN_CONNECTIONS } from '../steps/connections';
import { testConnection } from './connections';
import { applyAuth, type FetchLike } from './http';
import type { Connection, ConnectionAuth } from '../runtime/types';

const names = (id: string) => AUTH_SCHEMES.find((s) => s.id === id)!.fields.map((f) => `${f.name}:${f.type}`);

describe('auth schemes (CON-03)', () => {
  it('covers API keys in a header or the query, bearer tokens, basic auth, and both OAuth 2 flows', () => {
    expect(AUTH_SCHEMES.map((s) => [s.id, s.kind])).toEqual([
      ['apiKey', 'apiKey'],
      ['bearer', 'bearer'],
      ['basic', 'basic'],
      ['oauth2.authorizationCode', 'oauth2'],
      ['oauth2.clientCredentials', 'oauth2'],
    ]);
    expect(names('apiKey')).toEqual(['in:select', 'name:text', 'value:password']);
    expect(AUTH_SCHEMES[0].fields[0].props.options).toEqual([{ label: 'A header', value: 'header' }, { label: 'The query string', value: 'query' }]);
    expect(names('oauth2.authorizationCode')).toEqual(['authorizeUrl:text', 'clientId:text', 'clientSecret:password', 'tokenUrl:text', 'scopes:text']);
    expect(names('oauth2.clientCredentials')).not.toContain('authorizeUrl:text');
    // Every connection type names schemes that exist.
    for (const c of BUILT_IN_CONNECTIONS) for (const a of c.auth) expect(AUTH_SCHEMES.map((s) => s.id), c.type).toContain(a);
  });

  it('gives API keys, bearer tokens and basic auth the ConnectionAuth’s own keys, so a host can build it from the answers', () => {
    const answers: Record<string, Record<string, string>> = { apiKey: { in: 'query', name: 'key', value: 'k_1' }, bearer: { token: 't_1' }, basic: { username: 'u', password: 'p' } };
    for (const s of AUTH_SCHEMES.filter((x) => x.kind !== 'oauth2')) {
      const auth = { kind: s.kind, ...Object.fromEntries(s.fields.map((f) => [f.name, answers[s.id][f.name]])) } as ConnectionAuth;
      const url = new URL('https://api.example.com/');
      const headers = new Headers();
      applyAuth({ id: 'c', type: 'http', auth }, url, headers);
      expect(url.search + (headers.get('authorization') ?? ''), s.id).not.toBe('');
    }
    // Secrets are password fields; nothing in a scheme is a template.
    expect(AUTH_SCHEMES.flatMap((s) => s.fields).every((f) => f.template === false)).toBe(true);
    expect(AUTH_SCHEMES.flatMap((s) => s.fields.filter((f) => f.type === 'password').map((f) => f.name))).toEqual(['value', 'token', 'password', 'clientSecret', 'clientSecret']);
  });
});

describe('connection tests (CON-04)', () => {
  const slack = BUILT_IN_CONNECTIONS.find((c) => c.type === 'slack')!;
  const conn: Connection = { id: 'conn_slack', type: 'slack', auth: { kind: 'bearer', token: 'xoxb-1' } };
  const fake = (status: number, body: unknown) => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetch: FetchLike = async (url, init) => (calls.push({ url, init }), new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }));
    return { fetch, calls, resolveHost: async () => ['203.0.113.10'] };
  };

  it('calls Slack’s auth.test with the connection’s token and reads its answer', async () => {
    const ok = fake(200, { ok: true, team: 'Acme' });
    expect(await testConnection(slack, conn, ok)).toEqual({ ok: true, status: 200, message: 'Connection works' });
    expect(ok.calls[0]).toMatchObject({ url: 'https://slack.com/api/auth.test', init: { method: 'POST' } });
    expect(new Headers(ok.calls[0].init.headers).get('authorization')).toBe('Bearer xoxb-1');
    // Slack answers 200 with ok: false.
    expect(await testConnection(slack, conn, fake(200, { ok: false, error: 'invalid_auth' }))).toEqual({ ok: false, status: 200, message: 'invalid_auth' });
    expect(await testConnection(slack, conn, fake(401, {}))).toMatchObject({ ok: false, status: 401, needsReauth: true });
    expect(await testConnection(slack, conn, fake(503, {}))).toMatchObject({ ok: false, status: 503 });
  });

  it('refuses a private address, and says when a type has no test', async () => {
    const r = await testConnection({ type: 'orbit', label: 'Orbit', auth: ['bearer'], test: { url: 'http://169.254.169.254/latest' } }, conn, fake(200, {}));
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/Couldn’t reach/);
    expect(await testConnection(BUILT_IN_CONNECTIONS.find((c) => c.type === 'http')!, conn)).toEqual({ ok: false, message: 'HTTP API connections have no test call' });
  });
});
