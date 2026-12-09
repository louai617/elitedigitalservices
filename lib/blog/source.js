import 'server-only';
import { getPublishedArticles as fileArticles, getArticleBySlug as fileArticle } from './store';
import { categoryTitle } from './schema';

/**
 * Where Insights come from. Published articles are managed by the SEO engine
 * in the team CRM (team.elitemedia.qa → SEO & Insights) and read from its
 * API; the CRM pings /api/revalidate-insights whenever something changes.
 *
 * Without INSIGHTS_API_URL (or PORTFOLIO_API_URL — same CRM), or if the CRM
 * can't be reached, the article files in content/posts are used, so the
 * blog never goes blank.
 */
export const INSIGHTS_TAG = 'insights';
const base = () => (process.env.INSIGHTS_API_URL || process.env.PORTFOLIO_API_URL || '').replace(/\/$/, '');
export const usesCrm = () => !!base();

async function crm(path) {
  const res = await fetch(`${base()}${path}`, { next: { revalidate: 300, tags: [INSIGHTS_TAG] }, signal: AbortSignal.timeout(5000) });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** One shape for both sources. CRM articles carry Markdown `body`; file ones carry `sections`. */
function fromCrm(a) {
  return {
    ...a,
    seoDescription: a.metaDescription,
    category: a.category?.slug || null,
    categoryName: a.language === 'ar' ? a.category?.nameAr || a.category?.name : a.category?.name || 'Insights',
    services: a.category?.services || [],
    keywords: [a.primaryKeyword, ...(a.secondaryKeywords || [])].filter(Boolean),
    language: a.language || 'en',
  };
}
function fromFile(a) {
  return { ...a, categoryName: categoryTitle(a.category), services: [], language: 'en', translations: [], faqs: [], references: [] };
}

/** { articles, categories, trending } — articles newest first. */
export async function getInsights() {
  if (usesCrm()) {
    try {
      const data = await crm('/api/insights');
      return { articles: data.articles.map(fromCrm), categories: data.categories || [], trending: data.trending || [], source: 'crm' };
    } catch (e) {
      console.error(`[insights] CRM unavailable (${e.message}); using article files`);
    }
  }
  const articles = (await fileArticles()).map(fromFile);
  const cats = [...new Set(articles.map((a) => a.category))].map((slug) => ({ slug, name: categoryTitle(slug) }));
  return { articles, categories: cats, trending: [], source: 'files' };
}

export async function getPublishedArticles() {
  return (await getInsights()).articles;
}

export async function getArticle(slug) {
  if (usesCrm()) {
    try {
      const data = await crm(`/api/insights/${encodeURIComponent(slug)}`);
      if (data?.article) return fromCrm(data.article);
      // Not in the CRM: fall through so older file-based articles keep working.
    } catch (e) {
      console.error(`[insights] CRM unavailable (${e.message}); using article files`);
    }
  }
  const a = await fileArticle(slug);
  return a ? fromFile(a) : null;
}
