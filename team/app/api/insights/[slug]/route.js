import { db } from "@/lib/db";
import { publicArticle } from "@/lib/seo/public";

export const dynamic = "force-dynamic";

/** One published article, with its other-language editions (for hreflang). */
export async function GET(_req, { params }) {
  const { slug } = await params;
  const a = await db.insightArticle.findFirst({
    where: { slug: decodeURIComponent(slug), status: "PUBLISHED", publishedAt: { lte: new Date() } },
    include: { category: true },
  });
  if (!a) return Response.json({ error: "Not found" }, { status: 404 });
  const translations = await db.insightArticle.findMany({
    where: { translationGroup: a.translationGroup, status: "PUBLISHED", NOT: { id: a.id } },
    select: { slug: true, language: true },
  });
  return Response.json({ article: { ...publicArticle(a, { full: true }), translations } }, { headers: { "Cache-Control": "public, max-age=60" } });
}
