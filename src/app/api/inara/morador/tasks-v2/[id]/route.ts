import { handleInaraV2TaskPatch } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleInaraV2TaskPatch(request, id, 'resident');
}
