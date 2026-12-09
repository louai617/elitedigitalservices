import { timingSafeEqual } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { INSIGHTS_TAG } from '@/lib/blog/source';

/** Called by the team CRM when an article is published, updated or removed. */
export async function POST(request) {
  const secret = process.env.PORTFOLIO_REVALIDATE_SECRET;
  const given = request.headers.get('x-revalidate-secret') || '';
  if (!secret || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response('Forbidden', { status: 403 });
  }
  revalidateTag(INSIGHTS_TAG);
  revalidatePath('/blog');
  revalidatePath('/blog/[slug]', 'page');
  revalidatePath('/blog/rss.xml');
  revalidatePath('/sitemap.xml');
  return Response.json({ revalidated: true });
}
