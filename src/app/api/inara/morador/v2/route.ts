import { handleInaraV2OverviewGet } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return handleInaraV2OverviewGet(request, 'resident');
}
