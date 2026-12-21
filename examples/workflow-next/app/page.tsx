/**
 * A server component: it loads the draft on the server and hands it to the
 * client component that holds the editor.
 */
import { cookies } from 'next/headers';
import { ACCOUNTS, accountFromCookie } from '@/lib/account';
import { server } from '@/lib/server';
import { WORKFLOW_ID } from '@/lib/workflow';
import { AutomationScreen } from './automation-screen';

// The draft changes with every save; render per request.
export const dynamic = 'force-dynamic';

export default async function Page() {
  // The session, as the routes read it.
  const account = accountFromCookie((await cookies()).get('kw_account')?.value);
  const { definition, revision } = await server().app.getWorkflow(account.tenantId, WORKFLOW_ID);
  return (
    <AutomationScreen
      workflowId={WORKFLOW_ID}
      definition={definition}
      revision={revision}
      account={{ tenantId: account.tenantId, user: account.user, connectionFlow: account.connectionFlow }}
      accounts={Object.values(ACCOUNTS).map((a) => ({ tenantId: a.tenantId, name: a.name }))}
      allowedSteps={account.allowedSteps}
      permissions={account.permissions}
      webhookPath={`/api/hooks/${account.tenantId}/${WORKFLOW_ID}`}
    />
  );
}
