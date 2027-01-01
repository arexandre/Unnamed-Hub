import { handleInaraTaskPost } from '@/core/db/inaraRouteHandlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handleInaraTaskPost(request, 'resident');
}
