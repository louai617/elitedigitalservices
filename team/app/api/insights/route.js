import { db } from "@/lib/db";
import { publicArticle, publishedArticles, trendingSlugs } from "@/lib/seo/public";

export const dynamic = "force-dynamic";

/** Published Insights for the website: list, categories, trending (from real Search Console clicks). */
export async function GET() {
  const [articles, categories, trending] = await Promise.all([
    publishedArticles(),
    db.insightCategory.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" }, select: { slug: true, name: true, nameAr: true, services: true } }),
    trendingSlugs(5),
  ]);
  return Response.json(
    { articles: articles.map((a) => publicArticle(a)), categories, trending },
    { headers: { "Cache-Control": "public, max-age=60" } }
  );
}
