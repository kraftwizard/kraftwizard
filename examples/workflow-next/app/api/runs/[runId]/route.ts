import { server } from '@/lib/server';

type Context = { params: Promise<{ runId: string }> };

export async function GET(request: Request, context: Context) {
  return server().routes.getRun(request, await context.params);
}

export async function POST(request: Request, context: Context) {
  return server().routes.actOnRun(request, await context.params);
}
