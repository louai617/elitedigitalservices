// One-off: move the website's existing file-based articles (content/posts/*.json)
// into the SEO engine, so the CRM manages every Insights article. Skips slugs
// that already exist, so it's safe to run again.
//
//   node scripts/import-insights.mjs [/var/www/ems/content/posts]
import { PrismaClient } from "@prisma/client";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const dir = process.argv[2] || path.resolve(process.cwd(), "../content/posts");
const db = new PrismaClient();
const CATEGORY_MAP = {
  "ai-automation": "ai-automation", "web-development": "web-development", "digital-marketing": "digital-marketing-seo",
  "social-media": "digital-marketing-seo", "paid-advertising": "digital-marketing-seo", "branding-design": "digital-marketing-seo",
  "business-growth": "digital-transformation", "qatar-business": "qatar-middle-east", "hospitality-tourism": "qatar-middle-east", "real-estate-marketing": "qatar-middle-east",
};
const toMarkdown = (a) => [a.intro, ...(a.sections || []).map((s) => [`## ${s.heading}`, ...(s.paragraphs || []), ...(s.list || []).map((l) => `- ${l}`)].join("\n\n"))].filter(Boolean).join("\n\n");
const words = (t) => t.replace(/[#*\-\[\]()]/g, " ").split(/\s+/).filter(Boolean).length;

let files = [];
try { files = (await readdir(dir)).filter((f) => f.endsWith(".json")); } catch { console.log(`✓ insights: no article folder at ${dir}, nothing to import`); process.exit(0); }
let added = 0;
try {
  for (const f of files) {
    const a = JSON.parse(await readFile(path.join(dir, f), "utf8"));
    if (!a.slug || await db.insightArticle.findUnique({ where: { slug: a.slug } })) continue;
    const cat = await db.insightCategory.findUnique({ where: { slug: CATEGORY_MAP[a.category] || "digital-marketing-seo" } });
    const body = toMarkdown(a);
    const wc = words(body);
    await db.insightArticle.create({
      data: {
        slug: a.slug, language: "en", translationGroup: `file_${a.slug}`, title: a.title, seoTitle: a.seoTitle || a.title, metaDescription: a.seoDescription || a.excerpt || "",
        excerpt: a.excerpt || "", body, primaryKeyword: (a.keywords?.[0] || a.title).toLowerCase(), secondaryKeywords: (a.keywords || []).slice(1), tags: a.tags || [],
        faqs: [], references: [], image: a.image || null, imageAlt: a.imageAlt || null, wordCount: wc, readingTime: Math.max(1, Math.round(wc / 220)),
        status: a.status === "published" ? "PUBLISHED" : "DRAFT", publishedAt: a.publishedAt ? new Date(a.publishedAt) : null,
        contentUpdatedAt: a.publishedAt ? new Date(a.publishedAt) : null, author: a.author || "EMS Editorial Team", categoryId: cat?.id || null,
        generatedBy: a.generatedBy ? { ...a.generatedBy, importedFrom: "content/posts" } : { importedFrom: "content/posts" },
      },
    });
    added++;
  }
  console.log(`✓ insights: ${added} article(s) imported from ${dir}`);
} finally {
  await db.$disconnect();
}
