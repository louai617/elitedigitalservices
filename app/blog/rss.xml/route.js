import { getPublishedArticles } from '@/lib/blog/source';
import { site } from '@/lib/site-config';

export const revalidate = 300;

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** RSS 2.0 feed of published Insights (latest 30). */
export async function GET() {
  const articles = (await getPublishedArticles()).slice(0, 30);
  const items = articles.map((a) => {
    const url = `${site.url}/blog/${encodeURIComponent(a.slug)}`;
    const image = a.image ? (a.image.startsWith('http') ? a.image : `${site.url}${a.image}`) : null;
    return `    <item>
      <title>${esc(a.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>
      <description>${esc(a.excerpt || a.seoDescription)}</description>
      <category>${esc(a.categoryName)}</category>${image ? `\n      <enclosure url="${esc(image)}" type="${image.endsWith('.svg') ? 'image/svg+xml' : 'image/png'}" length="0"/>` : ''}
    </item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${esc(site.name)} — Insights</title>
    <link>${site.url}/blog</link>
    <description>Practical writing on AI, web development, digital marketing and digital transformation for businesses in Qatar and the GCC.</description>
    <language>en</language>
    <atom:link href="${site.url}/blog/rss.xml" rel="self" type="application/rss+xml"/>
${articles[0] ? `    <lastBuildDate>${new Date(articles[0].updatedAt || articles[0].publishedAt).toUTCString()}</lastBuildDate>\n` : ''}${items.join('\n')}
  </channel>
</rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
