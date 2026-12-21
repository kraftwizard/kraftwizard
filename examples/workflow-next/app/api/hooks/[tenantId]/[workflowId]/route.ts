import { server } from '@/lib/server';

type Context = { params: Promise<{ tenantId: string; workflowId: string }> };

// The trigger's own Method setting decides which of these is accepted (405 otherwise).
async function handle(request: Request, context: Context) {
  return server().routes.webhook(request, await context.params);
}

export { handle as GET, handle as POST, handle as PUT };
