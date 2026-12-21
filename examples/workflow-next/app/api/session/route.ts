import { server } from '@/lib/server';

export async function POST(request: Request) {
  return server().routes.switchAccount(request);
}
