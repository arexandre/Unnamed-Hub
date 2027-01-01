import { handleNoteDelete, handleNotePatch } from '@/core/db/inaraRouteHandlers';

export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleNotePatch(request, id, 'resident');
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return handleNoteDelete(request, id, 'resident');
}
