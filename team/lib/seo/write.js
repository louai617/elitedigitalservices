import "server-only";
import { generate } from "./gemini";
import { researchPrompt } from "./research";
import { extractLinks, parseMarkdown, plainText, slugify, truncateAtWord, wordCount, readingTime } from "./text";
import { safeUrl } from "./sanitize";

/** Article writing with Gemini, then strict post-processing of what came back. */
const ARTICLE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING", description: "H1 headline" },
    seoTitle: { type: "STRING", description: "<= 60 characters, primary keyword near the start" },
    metaDescription: { type: "STRING", description: "140-155 characters" },
    slug: { type: "STRING", description: "3-7 words, lowercase, hyphens" },
    excerpt: { type: "STRING", description: "1-2 sentences for cards" },
    body: { type: "STRING", description: "The article in Markdown, without the H1" },
    secondaryKeywords: { type: "ARRAY", items: { type: "STRING" } },
    tags: { type: "ARRAY", items: { type: "STRING" } },
    faqs: { type: "ARRAY", items: { type: "OBJECT", properties: { question: { type: "STRING" }, answer: { type: "STRING" } }, required: ["question", "answer"] } },
    referenceIds: { type: "ARRAY", items: { type: "INTEGER" }, description: "ids of the sources actually used" },
    imagePrompt: { type: "STRING" },
    imageAlt: { type: "STRING" },
    ogTitle: { type: "STRING" },
    ogDescription: { type: "STRING" },
  },
  required: ["title", "seoTitle", "metaDescription", "slug", "excerpt", "body", "secondaryKeywords", "tags", "faqs", "referenceIds", "imagePrompt", "imageAlt", "ogTitle", "ogDescription"],
};

const FORMAT_GUIDE = {
  cost_guide: "Cost guide — explain what drives the price, typical tiers/packages and what each includes, hidden costs, how to compare quotes. Give price figures ONLY from EMS FACTS or the sources; otherwise describe tiers without numbers and say how to get an accurate quote.",
  how_to_choose: "How to choose — the criteria that matter, red flags, questions to ask, a short decision checklist.",
  comparison: "Comparison — a clear side-by-side (use a list per option), who each option suits, and a direct recommendation by situation.",
  industry_playbook: "Industry playbook — what customers in this industry in Qatar expect, what to build/do first, examples specific to the industry, mistakes, a 30/60/90-day plan.",
  problem: "Problem → fix — the likely causes in order of probability, how to check each, and the fix.",
  how_to: "Step-by-step how-to — numbered steps, tools, time and cost involved, common snags.",
  checklist: "Checklist — a usable checklist the reader can copy, grouped by phase, with a line of why for each item.",
  local_practical: "Local practical guide — Qatar-specific options, requirements and steps; name official bodies only when a source supports it.",
  seasonal: "Seasonal — dates, lead times, campaign ideas and a countdown plan the reader can follow.",
};

export const AVOID_PHRASES = [
  "in today's fast-paced", "in today's digital", "ever-evolving", "ever-changing landscape", "delve", "dive deep", "deep dive", "unlock the power", "unleash", "game-changer", "game changer",
  "revolutionize", "revolutionise", "tapestry", "navigating the", "in the realm of", "it's important to note", "it is important to note", "in conclusion", "a testament to",
  "seamlessly", "cutting-edge", "harness the power", "elevate your", "look no further", "the world of", "embark on", "paradigm shift",
];

const SYSTEM = (lang) => `You are a senior editor at Elite Media Solutions (EMS), a digital agency in Doha, Qatar. You write ${lang === "ar" ? "in Modern Standard Arabic, natively — not translated English" : "in clear British English"} for business owners and managers in Qatar and the GCC.

Non-negotiable rules:
- Never invent statistics, percentages, studies, surveys, quotes, people, companies' internal figures or citations. Use a number ONLY if it appears in the provided sources or verified notes, and link that source right where you use it.
- Link external sources only with the exact URLs provided. Link internally only to the internal URLs provided. Never make up a URL.
- Never copy sentences from the sources; synthesise in your own words.
- Answer the search intent directly and early. Be specific and practical: steps, examples, checklists, decisions the reader can make.
- No filler, no hype, no keyword stuffing, no repetition. Avoid these phrases entirely: ${AVOID_PHRASES.join(", ")}.
- Mention EMS at most twice in the body, only where genuinely useful.`;

export async function writeArticle(research, { category, wordsMin, wordsMax, revisionNotes = null, previous = null }) {
  const lang = research.topic.language;
  const prompt = `${researchPrompt(research)}

INTERNAL PAGES you may link to (use only these paths, 2-4 links where they genuinely help the reader; always include the most relevant service page once):
${research.internalLinks.map((l) => `- ${l.path} — ${l.title}: ${l.about || ""}`).join("\n")}

ARTICLE BRIEF
- Working title: ${research.topic.title}
- Category: ${category?.name || "Insights"}
- Primary keyword: ${research.topic.primaryKeyword}
- Secondary keywords: ${(research.topic.secondaryKeywords || []).join(", ") || "(choose 3-5 natural variants)"}
- Search intent: ${research.topic.searchIntent || "informational"}
- Audience: ${research.topic.audience || "business owners and managers in Qatar and the GCC"}
- Target location: ${research.topic.location}
- Questions readers ask: ${(research.questions || []).join(" | ") || "(infer from the sources)"}
- Length: ${wordsMin}-${wordsMax} words in "body".
${research.topic.format ? `- Format: ${FORMAT_GUIDE[research.topic.format] || research.topic.format}` : ""}
${research.topic.season ? `- Seasonal: written ahead of ${research.topic.season.event} (${research.topic.season.date}); make dates and lead times concrete.` : ""}

TITLE: lead with the search phrase people type, be specific and confident (the angle a sharp local agency would take), and add "(${new Date().getFullYear()} Guide)" or the year only for cost guides, comparisons and other time-sensitive pieces. Never generic ("a practical guide for businesses").

STRUCTURE of "body" (Markdown, no H1):
- Opening paragraph (2-4 sentences) that uses the primary keyword naturally and says what the reader will get.
- 4-7 "## " sections with descriptive headings (at least one includes the primary keyword or a close variant); use "### " sub-sections where it helps. Use bullet or numbered lists for steps and checklists.
- At least one concrete, realistic example relevant to businesses in ${research.topic.location === "GLOBAL" ? "the GCC" : research.topic.location} — clearly framed as an illustration, not a real case, unless a source documents it.
- Cite 2-5 sources inline as Markdown links to their exact URLs.
- A short final "## " section with clear next steps.
- Do NOT put the FAQ in the body; put 3-5 FAQs in "faqs" (answers 2-4 sentences, self-contained).
Also return: an SEO title (<=60 chars), meta description (140-155 chars), slug${lang === "ar" ? " (Arabic words allowed)" : ""}, excerpt, tags (3-6), referenceIds (source ids you used), an image prompt for an on-brand editorial illustration (dark background, gold accents, no text, no logos, no real people) and its alt text, and Open Graph title/description.
${previous ? `\nREVISE the previous draft below. Fix every issue listed, keep what works, keep the same slug.\nISSUES TO FIX:\n${revisionNotes.map((n) => `- ${n}`).join("\n")}\n\nPREVIOUS DRAFT:\n${previous}` : ""}`;

  const r = await generate({ system: SYSTEM(lang), prompt, schema: ARTICLE_SCHEMA, temperature: 0.7 });
  return { draft: postProcess(r.json, research), model: r.model, usage: r.usage };
}

/**
 * Enforce the rules on the model's output instead of trusting it:
 * unknown links are unlinked, references come only from real sources, lengths are capped.
 */
export function postProcess(d, research) {
  const allowedInternal = new Set(research.internalLinks.map((l) => l.path));
  const sourceByUrl = new Map(research.sources.map((s) => [s.url, s]));
  const removed = [];
  let body = String(d.body || "").replace(/^#\s+.*\n+/, ""); // drop a stray H1
  body = body.replace(/(?<!!)\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    if (url.startsWith("/")) {
      const path = url.replace(/[?#].*$/, "") + (url.includes("#") ? "#" + url.split("#")[1] : "");
      if (allowedInternal.has(url) || allowedInternal.has(path)) return m;
    } else if (sourceByUrl.has(safeUrl(url) || url) || sourceByUrl.has(url)) return m;
    removed.push(url);
    return text;
  });
  // Images aren't part of generated bodies (covers are separate).
  body = body.replace(/!\[[^\]]*\]\([^)]*\)/g, "");

  const linkedSources = extractLinks(body).map((l) => sourceByUrl.get(l.url)).filter(Boolean);
  const chosen = (d.referenceIds || []).map((id) => research.sources.find((s) => s.id === id)).filter(Boolean);
  const references = [...new Map([...linkedSources, ...chosen].map((s) => [s.url, { title: s.title, url: s.url, publisher: s.publisher, publishedAt: s.publishedAt }])).values()];

  const words = wordCount(body);
  const lang = research.topic.language;
  return {
    title: String(d.title || research.topic.title).trim().slice(0, 140),
    seoTitle: truncateAtWord(d.seoTitle || d.title, 60),
    metaDescription: truncateAtWord(d.metaDescription || d.excerpt, 158),
    slug: slugify(d.slug || d.title) || slugify(research.topic.primaryKeyword),
    excerpt: truncateAtWord(d.excerpt, 240),
    body: body.trim(),
    primaryKeyword: research.topic.primaryKeyword,
    secondaryKeywords: [...new Set([...(research.topic.secondaryKeywords || []), ...(d.secondaryKeywords || [])].map((k) => String(k).toLowerCase().trim()).filter(Boolean))].slice(0, 8),
    tags: (d.tags || []).map((t) => String(t).trim()).filter(Boolean).slice(0, 6),
    faqs: (d.faqs || []).filter((f) => f.question && f.answer).slice(0, 6).map((f) => ({ question: String(f.question).trim(), answer: plainText(f.answer) })),
    references,
    imagePrompt: String(d.imagePrompt || "").slice(0, 600),
    imageAlt: String(d.imageAlt || d.title).slice(0, 200),
    ogTitle: truncateAtWord(d.ogTitle || d.seoTitle || d.title, 70),
    ogDescription: truncateAtWord(d.ogDescription || d.metaDescription, 200),
    wordCount: words,
    readingTime: readingTime(words, lang),
    language: lang,
    removedLinks: removed,
    headings: parseMarkdown(body).filter((b) => b.type === "h2" || b.type === "h3").length,
  };
}
