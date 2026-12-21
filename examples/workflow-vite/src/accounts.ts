/**
 * Two accounts on different plans, to show what changes per account: the
 * steps the plan includes, what the person may do, and their connections.
 * In your app these come from your session and billing records.
 */
import type { Connection, Permissions } from '@kraftwizard/workflow-builder';

export interface Account {
  tenantId: string;
  name: string;
  user: string;
  /** Step types or groups the plan includes; null for all. */
  allowedSteps: string[] | null;
  permissions: Permissions;
  /** The account's app connections, by connection type. */
  connections: Record<string, Connection[]>;
}

export const ACCOUNTS: Account[] = [
  {
    tenantId: 'acme',
    name: 'Acme · Pro plan',
    user: 'ada@acme.example',
    allowedSteps: null,
    permissions: { edit: true, test: true, publish: true, actOnRuns: true },
    connections: { slack: [{ id: 'conn_acme_slack', label: 'Acme workspace', via: 'Slack', status: 'ok' }] },
  },
  {
    tenantId: 'globex',
    name: 'Globex · Starter plan, editor role',
    user: 'hank@globex.example',
    allowedSteps: ['Triggers', 'Logic', 'Utilities', 'app.notifyTeam'],
    // May edit and test; publishing and run actions are for admins.
    permissions: { edit: true, test: true, publish: false, actOnRuns: false },
    connections: {},
  },
];
