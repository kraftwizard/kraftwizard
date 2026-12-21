import { server } from '@/lib/server';

export async function GET(request: Request) {
  return server().routes.listConnections(request);
}

export async function POST(request: Request) {
  return server().routes.createConnection(request);
}
