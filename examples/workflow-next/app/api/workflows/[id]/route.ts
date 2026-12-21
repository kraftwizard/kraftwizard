import { server } from '@/lib/server';

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  return server().routes.getWorkflow(request, await context.params);
}

export async function PUT(request: Request, context: Context) {
  return server().routes.saveDraft(request, await context.params);
}
