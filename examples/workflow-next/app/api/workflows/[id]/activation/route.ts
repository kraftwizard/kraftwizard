import { server } from '@/lib/server';

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: Context) {
  return server().routes.activate(request, await context.params);
}

export async function DELETE(request: Request, context: Context) {
  return server().routes.deactivate(request, await context.params);
}
