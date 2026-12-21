import { server } from '@/lib/server';

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return server().routes.versions(request, await context.params);
}
