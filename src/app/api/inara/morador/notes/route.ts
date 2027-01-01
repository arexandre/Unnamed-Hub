import { handleNotePost } from '@/core/db/inaraRouteHandlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handleNotePost(request, 'resident');
}
