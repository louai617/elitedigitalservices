import "server-only";
import { db } from "../db";
import { articleMetrics } from "./gsc";

/** Public shape of an article — what the website renders. Nothing internal. */
export function publicArticle(a, { full = false } = {}) {
  return {
    slug: a.slug,
    language: a.language,
    title: a.title,
    seoTitle: a.seoTitle,
    metaDescription: a.metaDescription,
    excerpt: a.excerpt,
    category: a.category ? { slug: a.category.slug, name: a.category.name, nameAr: a.category.nameAr, services: a.category.services } : null,
    tags: a.tags,
    primaryKeyword: a.primaryKeyword,
    secondaryKeywords: a.secondaryKeywords,
    image: a.image,
    imageAlt: a.imageAlt,
    ogTitle: a.ogTitle,
    ogDescription: a.ogDescription,
    author: a.author,
    readingTime: a.readingTime,
    wordCount: a.wordCount,
    publishedAt: a.publishedAt,
    updatedAt: a.contentUpdatedAt || a.publishedAt,
    translationGroup: a.translationGroup,
    ...(full && { body: a.body, faqs: a.faqs, references: a.references }),
  };
}

export async function publishedArticles() {
  return db.insightArticle.findMany({
    where: { status: "PUBLISHED", publishedAt: { lte: new Date() } },
    orderBy: { publishedAt: "desc" },
    include: { category: true },
  });
}

/** Most-clicked articles from Search Console (28 days); empty when not connected. */
export async function trendingSlugs(limit = 5) {
  const m = await articleMetrics(28).catch(() => new Map());
  return [...m]
    .filter(([p, v]) => p.startsWith("/blog/") && v.clicks > 0)
    .sort((a, b) => b[1].clicks - a[1].clicks)
    .slice(0, limit)
    .map(([p]) => decodeURIComponent(p.slice(6)));
}
