import { server } from '@/lib/server';

// A test run streams its events; never cache or prerender it.
export const dynamic = 'force-dynamic';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return server().routes.testRun(request, await context.params);
}
