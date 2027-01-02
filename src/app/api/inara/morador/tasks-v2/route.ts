import { handleInaraV2TaskPost } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handleInaraV2TaskPost(request, 'resident');
}
