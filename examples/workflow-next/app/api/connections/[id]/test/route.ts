import { server } from '@/lib/server';

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  return server().routes.testConnection(request, await context.params);
}
