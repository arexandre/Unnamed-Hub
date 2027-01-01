import { handleInaraTaskDelete, handleInaraTaskPatch } from '@/core/db/inaraRouteHandlers';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleInaraTaskPatch(request, id, 'full');
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleInaraTaskDelete(request, id, 'full');
}
