/**
 * What the editor asks the host for: the account's app connections and the
 * options of fields that list your data (forms, channels).
 */
import type { Connection, ConnectionsAdapter, DataSource } from '@kraftwizard/workflow-builder';
import type { Account } from './accounts';

export function connectionsFor(account: Account): ConnectionsAdapter {
  return {
    async list(type) {
      return account.connections[type] ?? [];
    },
    // "New connection" and "Reconnect": your OAuth flow goes here (a popup, then the new connection).
    async request(type, { reconnect }) {
      const list = (account.connections[type] ??= []);
      if (reconnect) {
        const existing = list.find((c) => c.id === reconnect);
        if (existing) existing.status = 'ok';
        return existing ?? null;
      }
      const created: Connection = { id: `conn_${account.tenantId}_${type}_${list.length + 1}`, label: `${type} connection ${list.length + 1}`, via: type, status: 'ok' };
      list.push(created);
      return created;
    },
    async test(connection) {
      return connection.status === 'needs_reauth' ? { ok: false, message: 'Reconnect this workspace' } : { ok: true };
    },
  };
}

export const dataSources: Record<string, DataSource> = {
  // The Form submitted trigger's Form field.
  forms: async () => [
    { label: 'Contact form', value: 'contact' },
    { label: 'Demo request', value: 'demo' },
  ],
  // The Slack message step's Channel field, for the chosen connection.
  'slack.channels': async ({ connection }) =>
    connection
      ? [
          { label: '#sales', value: 'C_SALES' },
          { label: '#support', value: 'C_SUPPORT' },
        ]
      : [],
};
