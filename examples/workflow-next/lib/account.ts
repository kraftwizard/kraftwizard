/**
 * Who is signed in, and what their account may do. This stands in for your
 * own session and plan lookup: derive the tenant from the session, never
 * from anything the browser sends.
 */
import type { Permissions } from '@kraftwizard/workflow-builder';

export interface Account {
  tenantId: string;
  name: string;
  user: string;
  /** Step types or groups this account's plan includes; null for all. */
  allowedSteps: string[] | null;
  permissions: Permissions;
  /**
   * How New connection and Reconnect work for this account: through this
   * app's own sign-in flow (`onRequestConnection`), or the editor's own
   * dialog for an API key or token (`connections.create`).
   */
  connectionFlow: 'own' | 'dialog';
}

export const ACCOUNTS: Record<string, Account> = {
  acme: {
    tenantId: 'acme',
    name: 'Acme · Pro plan, admin',
    user: 'ada@acme.example',
    allowedSteps: ['Triggers', 'Logic', 'Utilities', 'app.notifyTeam', 'app.postToChat', 'approval.request'],
    permissions: { edit: true, test: true, publish: true, actOnRuns: true, viewRuns: true },
    connectionFlow: 'own',
  },
  globex: {
    tenantId: 'globex',
    name: 'Globex · Starter plan, editor',
    user: 'hank@globex.example',
    // No approvals on Starter.
    allowedSteps: ['Triggers', 'Logic', 'Utilities', 'app.notifyTeam', 'app.postToChat'],
    // May edit and test; publishing and run actions are for admins.
    permissions: { edit: true, test: true, publish: false, actOnRuns: false, viewRuns: true },
    connectionFlow: 'dialog',
  },
};

/** The account a session cookie names; Acme when there's none. */
export function accountFromCookie(value: string | undefined): Account {
  return ACCOUNTS[decodeURIComponent(value ?? '')] ?? ACCOUNTS.acme;
}

/** The account of the person making this request: a cookie standing in for your session. */
export function currentAccount(request?: Request): Account {
  return accountFromCookie(/(?:^|;\s*)kw_account=([^;]+)/.exec(request?.headers.get('cookie') ?? '')?.[1]);
}

export const accountById = (tenantId: string): Account | undefined => ACCOUNTS[tenantId];
