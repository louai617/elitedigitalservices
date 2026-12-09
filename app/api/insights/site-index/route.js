import { site } from '@/lib/site-config';

/** Service pages, for the SEO engine's internal linking and CTAs. Public info only. */
export function GET() {
  return Response.json({
    url: site.url,
    services: site.services.map(({ slug, title, summary, keywords }) => ({ slug, title, summary, keywords })),
  });
}
