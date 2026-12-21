import { server } from '@/lib/server';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return server().routes.publish(request, await context.params);
}
