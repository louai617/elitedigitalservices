import "server-only";
import { db } from "../db";

/**
 * What the engine knows about the public website: its service pages (for
 * internal links and CTAs) and published articles. Service pages come from
 * the website itself (/api/insights/site-index), so they never drift; the
 * list below is only used if the website can't be reached.
 */
const FALLBACK_SERVICES = [
  { slug: "web-development", title: "Web Development", summary: "Websites, web apps and e-commerce built to perform.", keywords: ["website", "web development", "web design", "e-commerce", "web app"] },
  { slug: "ai-automation", title: "AI & Automation", summary: "AI agents, chatbots and workflow automation.", keywords: ["ai automation", "ai agent", "automation", "chatbot", "workflow automation"] },
  { slug: "social-media", title: "Social Media Marketing", summary: "Content and campaigns that turn an audience into enquiries.", keywords: ["social media", "instagram", "content marketing"] },
  { slug: "branding", title: "Branding & Design", summary: "Brand systems that stay consistent as the business grows.", keywords: ["branding", "brand identity", "logo design"] },
  { slug: "paid-advertising", title: "Paid Advertising", summary: "Google and Meta campaigns pointed at what converts.", keywords: ["google ads", "meta ads", "ppc", "paid advertising"] },
  { slug: "seo", title: "SEO & Lead Generation", summary: "Organic visibility that compounds into a pipeline.", keywords: ["seo", "search engine optimization", "lead generation"] },
];

export const publicSiteUrl = () => (process.env.PUBLIC_SITE_URL || "https://elitemedia.qa").replace(/\/$/, "");
const siteApi = () => (process.env.WEBSITE_INTERNAL_URL || "http://127.0.0.1:3000").replace(/\/$/, "");

let cache = { at: 0, services: null };
export async function getServices() {
  if (cache.services && Date.now() - cache.at < 3600_000) return cache.services;
  try {
    const res = await fetch(`${siteApi()}/api/insights/site-index`, { signal: AbortSignal.timeout(4000), cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.services) && data.services.length) {
        cache = { at: Date.now(), services: data.services };
        return data.services;
      }
    }
  } catch {}
  return FALLBACK_SERVICES;
}

/** Every URL an article may link to internally, with what it's about. */
export async function internalLinkTargets({ language = "en", excludeId = null } = {}) {
  const services = await getServices();
  const articles = await db.insightArticle.findMany({
    where: { status: "PUBLISHED", language, ...(excludeId && { NOT: { id: excludeId } }) },
    select: { id: true, slug: true, title: true, primaryKeyword: true, excerpt: true, categoryId: true },
    orderBy: { publishedAt: "desc" },
    take: 60,
  });
  return [
    ...services.map((s) => ({ kind: "service", path: `/services/${s.slug}`, title: s.title, about: s.summary, keywords: s.keywords || [], slug: s.slug })),
    { kind: "page", path: "/#contact", title: "Contact EMS", about: "Get in touch about a project", keywords: ["contact", "quote", "consultation"] },
    { kind: "page", path: "/#projects", title: "EMS portfolio", about: "Recent client work", keywords: ["portfolio", "case study", "our work"] },
    ...articles.map((a) => ({ kind: "article", path: `/blog/${a.slug}`, title: a.title, about: a.excerpt, keywords: [a.primaryKeyword], id: a.id, categoryId: a.categoryId })),
  ];
}

/** Categories created on first run (editable in Settings → Categories). */
export const DEFAULT_CATEGORIES = [
  { slug: "ai-automation", name: "AI & Automation", nameAr: "الذكاء الاصطناعي والأتمتة", services: ["ai-automation"],
    themes: ["AI agents and autonomous workflows", "business process automation", "AI customer service", "AI tools and developments", "AI integration for companies", "business productivity using AI"] },
  { slug: "web-development", name: "Web Development & Technology", nameAr: "تطوير المواقع والتقنية", services: ["web-development", "ecommerce", "mobile-apps"],
    themes: ["website development", "website design trends", "e-commerce development", "custom software development", "SaaS platforms", "mobile app development", "website performance and security"] },
  { slug: "digital-marketing-seo", name: "Digital Marketing & SEO", nameAr: "التسويق الرقمي وتحسين محركات البحث", services: ["seo", "social-media", "paid-advertising", "video-production"],
    themes: ["search engine optimization", "Google ranking strategies", "social media marketing", "paid advertising", "lead generation", "content marketing", "conversion optimization"] },
  { slug: "digital-transformation", name: "Business & Digital Transformation", nameAr: "الأعمال والتحول الرقمي", services: ["ai-automation", "web-development"],
    themes: ["digital transformation", "business technology", "CRM and ERP systems", "business automation", "technology trends", "digital solutions for SMEs"] },
  { slug: "qatar-middle-east", name: "Qatar & Middle East", nameAr: "قطر والشرق الأوسط", services: ["seo", "web-development", "ai-automation"],
    themes: ["Qatar business technology trends", "digital transformation in Qatar", "Qatar startup ecosystem", "local business marketing", "technology adoption in the GCC", "business opportunities and digital innovation"] },
];
