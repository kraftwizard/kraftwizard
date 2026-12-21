/**
 * Connection manifests: how each kind of connection
 * authenticates — the fields the editor shows for API keys, bearer tokens,
 * basic auth and OAuth 2 — and the call that checks one works. Data only;
 * the OAuth flow is the host's, and `testConnection` in ./steps
 * makes the test call on the server.
 */
import type { ConnectionType, SettingsField } from './types';

/** An authentication scheme's ID. */
export type AuthSchemeId = 'apiKey' | 'bearer' | 'basic' | 'oauth2.authorizationCode' | 'oauth2.clientCredentials';

/**
 * How a connection authenticates: the fields the editor shows, and
 * the `ConnectionAuth` kind the host's credentials adapter builds from them.
 * For API keys, bearer tokens and basic auth the fields are that
 * `ConnectionAuth`'s own keys; for OAuth 2 they configure the host's flow,
 * which ends in an `oauth2` access token the host refreshes.
 */
export interface AuthScheme {
  id: AuthSchemeId;
  label: string;
  kind: 'apiKey' | 'bearer' | 'basic' | 'oauth2';
  /** Fields of type `password` hold secrets: the host stores them, never a definition. */
  fields: SettingsField[];
}

/** A kind of connection: the schemes it accepts, and a call that checks it works. */
export interface ConnectionManifest {
  type: ConnectionType;
  label: string;
  auth: AuthSchemeId[];
  /**
   * A call made with the connection's credentials to check it, such
   * as Slack's `auth.test`: 2xx passes, unless `failWhen` — HTTP request's
   * `errorWhen` syntax — says the body is an error.
   */
  test?: { method?: 'GET' | 'POST'; url: string; failWhen?: string };
}

const f = (type: string, name: string, label: string, props: Partial<SettingsField['props']> = {}, defaultValue?: unknown): SettingsField => ({
  id: `auth-${name}`,
  name,
  type,
  props: { label, required: true, ...props },
  template: false,
  ...(defaultValue === undefined ? {} : { defaultValue }),
});
const oauth = [f('text', 'clientId', 'Client ID'), f('password', 'clientSecret', 'Client secret'), f('text', 'tokenUrl', 'Token URL', { placeholder: 'https://auth.example.com/oauth/token' }), f('text', 'scopes', 'Scopes', { required: false, helperText: 'Separated by spaces.' })];

/** The built-in authentication schemes. */
export const AUTH_SCHEMES: AuthScheme[] = [
  {
    id: 'apiKey',
    label: 'API key',
    kind: 'apiKey',
    fields: [f('select', 'in', 'Send it in', { options: [{ label: 'A header', value: 'header' }, { label: 'The query string', value: 'query' }] }, 'header'), f('text', 'name', 'Name', { placeholder: 'X-API-Key' }), f('password', 'value', 'Key')],
  },
  { id: 'bearer', label: 'Bearer token', kind: 'bearer', fields: [f('password', 'token', 'Token')] },
  { id: 'basic', label: 'Basic auth', kind: 'basic', fields: [f('text', 'username', 'Username'), f('password', 'password', 'Password')] },
  { id: 'oauth2.authorizationCode', label: 'OAuth 2 (sign in)', kind: 'oauth2', fields: [f('text', 'authorizeUrl', 'Authorization URL', { placeholder: 'https://auth.example.com/authorize' }), ...oauth] },
  { id: 'oauth2.clientCredentials', label: 'OAuth 2 (client credentials)', kind: 'oauth2', fields: oauth },
];

const ALL: AuthSchemeId[] = AUTH_SCHEMES.map((s) => s.id);

/** The built-in connection types, with Slack's test call. */
export const BUILT_IN_CONNECTIONS: ConnectionManifest[] = [
  { type: 'slack', label: 'Slack', auth: ['oauth2.authorizationCode', 'bearer'], test: { method: 'POST', url: 'https://slack.com/api/auth.test', failWhen: 'ok = false' } },
  { type: 'http', label: 'HTTP API', auth: ALL },
  { type: 'ai', label: 'AI model', auth: ['bearer', 'apiKey'] },
  { type: 'mcp', label: 'MCP server', auth: ['bearer', 'apiKey', 'oauth2.authorizationCode'] },
];
