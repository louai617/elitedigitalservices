import { getInsights } from '@/lib/blog/source';
import { site } from '@/lib/site-config';
import { getPortfolio } from '@/lib/portfolio';
import { projectVideos } from '@/lib/project-seo';

// Regenerated on the same cadence as the blog, so a new article is listed
// within minutes of publishing without a rebuild.
export const revalidate = 300;

export default async function sitemap() {
  const [{ articles, categories }, projects] = await Promise.all([getInsights(), getPortfolio()]);

  // Note: /projects is only a redirect to the home page's projects section,
  // so it is deliberately absent — the case-study pages below are the real
  // indexable URLs.
  const staticRoutes = [
    { url: site.url, changeFrequency: 'monthly', priority: 1 },
    { url: `${site.url}/privacy`, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${site.url}/blog`, changeFrequency: 'daily', priority: 0.9, lastModified: articles[0] ? new Date(articles[0].updatedAt || articles[0].publishedAt) : new Date() },
  ].map((route) => ({ ...route, lastModified: new Date() }));

  const projectRoutes = projects.map((project) => ({
    url: `${site.url}/projects/${project.slug}`,
    lastModified: new Date(),
    changeFrequency: 'yearly',
    priority: project.videoGroups?.length ? 0.8 : 0.6,
    // Video sitemap entries, so the films can appear in Google video results.
    ...(project.videoGroups?.length && {
      videos: projectVideos(project).map((v) => ({
        title: v.name,
        description: v.description,
        thumbnail_loc: v.thumbnailUrl,
        content_loc: v.contentUrl,
        publication_date: v.uploadDate,
      })),
    }),
  }));

  const serviceRoutes = site.services.map((service) => ({
    url: `${site.url}/services/${service.slug}`,
    lastModified: new Date(),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  // Language editions link to each other (hreflang) in the sitemap too.
  const groups = new Map();
  for (const a of articles) if (a.translationGroup) groups.set(a.translationGroup, [...(groups.get(a.translationGroup) || []), a]);
  const articleRoutes = articles.map((article) => {
    const editions = (article.translationGroup && groups.get(article.translationGroup)) || [article];
    return {
      url: `${site.url}/blog/${encodeURIComponent(article.slug)}`,
      lastModified: new Date(article.updatedAt || article.publishedAt),
      changeFrequency: 'monthly',
      priority: 0.7,
      ...(editions.length > 1 && {
        alternates: { languages: Object.fromEntries(editions.map((e) => [e.language, `${site.url}/blog/${encodeURIComponent(e.slug)}`])) },
      }),
    };
  });

  // Only list categories that have at least one article.
  const present = new Set(articles.map((a) => a.category));
  const categoryRoutes = categories.filter((c) => present.has(c.slug)).map((c) => ({
    url: `${site.url}/blog?category=${c.slug}`,
    lastModified: new Date(),
    changeFrequency: 'weekly',
    priority: 0.5,
  }));

  return [...staticRoutes, ...serviceRoutes, ...projectRoutes, ...articleRoutes, ...categoryRoutes];
}
