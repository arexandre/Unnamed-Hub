import { handleInaraTelegramLinkPost } from '@/core/inara/inaraV2Handlers';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return handleInaraTelegramLinkPost(request, 'resident');
}
