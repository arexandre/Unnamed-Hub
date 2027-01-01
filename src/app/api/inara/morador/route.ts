import { handleInaraOverviewGet } from '@/core/db/inaraRouteHandlers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handleInaraOverviewGet(request, 'resident');
}
