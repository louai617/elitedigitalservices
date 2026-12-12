import "server-only";
import { db } from "../db";
import { generate } from "./gemini";
import { extractLinks, parseMarkdown, plainText, shingleOverlap, similarity, tokens, wordCount } from "./text";
import { AVOID_PHRASES } from "./write";
import { internalLinkTargets, publicSiteUrl } from "./site";

/**
 * SEO and quality checks. Every check says what it looked at, whether it
 * passed, and what to change — so the score is explainable. A high score
 * means the article follows good practice; it does not guarantee rankings.
 */
const check = (id, label, max, ok, message, fix, partial = null) => ({
  id, label, max,
  points: ok === true ? max : partial != null ? Math.round(max * partial) : 0,
  status: ok === true ? "pass" : partial != null && partial > 0 ? "warn" : "fail",
  message, fix: ok === true ? null : fix,
});

const includesPhrase = (text, phrase) => String(text || "").toLowerCase().includes(String(phrase || "").toLowerCase());

function sentenceStats(text, lang) {
  const sentences = text.split(/(?<=[.!?؟])\s+/).filter((s) => s.trim().split(/\s+/).length > 2);
  const words = text.split(/\s+/).filter(Boolean);
  const avg = sentences.length ? words.length / sentences.length : words.length;
  if (lang === "ar") return { avg, flesch: null };
  const syllables = words.reduce((s, w) => s + Math.max(1, (w.toLowerCase().replace(/[^a-z]/g, "").match(/[aeiouy]+/g) || []).length - (/e$/.test(w) ? 1 : 0)), 0);
  const flesch = 206.835 - 1.015 * avg - 84.6 * (syllables / Math.max(words.length, 1));
  return { avg, flesch };
}

/** Deterministic SEO score. `linkCheck` is the result of checkLinks(), if run. */
export async function seoAnalysis(a, { wordsMin = 1200, linkCheck = null } = {}) {
  const blocks = parseMarkdown(a.body);
  const text = plainText(a.body);
  const words = wordCount(a.body);
  const kw = a.primaryKeyword || "";
  const kwWords = tokens(kw);
  const firstPara = blocks.find((b) => b.type === "p")?.text || "";
  const h2 = blocks.filter((b) => b.type === "h2");
  const links = extractLinks(a.body);
  const internal = links.filter((l) => l.url.startsWith("/"));
  const external = links.filter((l) => /^https?:/.test(l.url));
  const checks = [];

  const tl = (a.seoTitle || "").length;
  checks.push(check("title_length", "SEO title length", 8, tl >= 30 && tl <= 60, `${tl} characters (aim for 30–60).`, tl > 60 ? "Shorten the SEO title so Google doesn't cut it off." : "Make the SEO title more descriptive.", tl > 0 && tl <= 70 ? 0.5 : 0));
  const kwInTitle = includesPhrase(a.seoTitle, kw);
  const kwStart = kwInTitle && a.seoTitle.toLowerCase().indexOf(kw.toLowerCase()) <= 25;
  checks.push(check("title_keyword", "Keyword in SEO title", 8, kwStart, kwInTitle ? (kwStart ? "Primary keyword appears near the start." : "Primary keyword is in the title, but late.") : "Primary keyword is missing from the SEO title.", "Put the primary keyword in the first half of the SEO title.", kwInTitle ? 0.6 : 0));
  const ml = (a.metaDescription || "").length;
  checks.push(check("meta_length", "Meta description length", 6, ml >= 120 && ml <= 160, `${ml} characters (aim for 120–160).`, "Rewrite the meta description to 120–160 characters.", ml >= 80 && ml <= 175 ? 0.5 : 0));
  checks.push(check("meta_keyword", "Keyword in meta description", 4, includesPhrase(a.metaDescription, kw) || kwWords.every((w) => includesPhrase(a.metaDescription, w)), "Checks the meta description mentions the topic.", "Mention the primary keyword naturally in the meta description."));
  const slugWords = (a.slug || "").split("-").filter(Boolean);
  const slugOk = a.slug && a.slug.length <= 75 && slugWords.length >= 2 && slugWords.length <= 8 && /^[\p{Ll}\p{Lo}\p{N}-]+$/u.test(a.slug);
  const slugKw = kwWords.filter((w) => a.slug?.includes(w)).length >= Math.min(2, kwWords.length);
  checks.push(check("slug", "URL slug", 6, slugOk && slugKw, `"/blog/${a.slug}" — ${slugWords.length} words.`, !slugOk ? "Use 2–8 lowercase words separated by hyphens." : "Include the main keyword words in the slug.", slugOk ? 0.5 : 0));

  let hierarchyOk = h2.length >= 3, hierarchyMsg = `${h2.length} H2 sections`;
  const firstHeading = blocks.find((b) => b.type === "h2" || b.type === "h3");
  if (firstHeading?.type === "h3") { hierarchyOk = false; hierarchyMsg += "; an H3 appears before the first H2"; }
  checks.push(check("headings", "Heading structure", 8, hierarchyOk, `${hierarchyMsg}.`, "Use at least 3 H2 sections, with H3s only inside them.", h2.length >= 2 ? 0.5 : 0));
  checks.push(check("keyword_intro", "Keyword in the opening", 6, includesPhrase(firstPara, kw), includesPhrase(firstPara, kw) ? "The opening paragraph uses the primary keyword." : "The opening paragraph doesn't use the primary keyword.", "Use the primary keyword naturally in the first paragraph."));
  const kwInH2 = h2.some((h) => includesPhrase(h.text, kw) || kwWords.filter((w) => includesPhrase(h.text, w)).length >= Math.max(1, kwWords.length - 1));
  checks.push(check("keyword_heading", "Keyword in a heading", 5, kwInH2, kwInH2 ? "At least one H2 covers the keyword." : "No H2 mentions the keyword.", "Rename one H2 to include the keyword or a close variant."));

  const occurrences = kw ? (text.toLowerCase().match(new RegExp(kw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length : 0;
  const density = words ? (occurrences * kwWords.length) / words * 100 : 0;
  checks.push(check("density", "Keyword usage", 6, density >= 0.3 && density <= 2.5, `Primary keyword used ${occurrences}× (${density.toFixed(1)}% of words).`, density > 2.5 ? "Reduce repetitions of the keyword — it reads as stuffing." : "Use the primary keyword a few more times where it reads naturally.", occurrences >= 1 && density <= 3.5 ? 0.5 : 0));

  const { avg, flesch } = sentenceStats(text, a.language);
  const readOk = avg <= 22 && (flesch == null || flesch >= 35);
  checks.push(check("readability", "Readability", 6, readOk, `Average sentence ${avg.toFixed(0)} words${flesch != null ? `, reading ease ${flesch.toFixed(0)}` : ""}.`, "Split long sentences and prefer plain words.", avg <= 28 ? 0.5 : 0));

  const hasService = internal.some((l) => l.url.startsWith("/services/"));
  checks.push(check("internal_links", "Internal links", 8, internal.length >= 2 && hasService, `${internal.length} internal link(s)${hasService ? ", including a service page" : ", no service page"}.`, "Link to the most relevant EMS service page and one related page.", internal.length >= 1 ? 0.5 : 0));
  const refs = Array.isArray(a.references) ? a.references.length : 0;
  checks.push(check("sources", "Cited sources", 6, external.length >= 2 && refs >= 2, `${external.length} source link(s) in the text, ${refs} reference(s).`, "Cite at least two credible sources inline.", external.length + refs >= 1 ? 0.5 : 0));
  const altOk = a.imageAlt && a.imageAlt.trim().length >= 15 && a.imageAlt.trim().toLowerCase() !== a.title?.trim().toLowerCase();
  checks.push(check("image_alt", "Image alt text", 4, !!(a.image && altOk), a.image ? (altOk ? "Cover has descriptive alt text." : "Alt text is missing or just repeats the title.") : "No cover image.", "Describe what the cover image shows in the alt text."));
  const lenOk = words >= wordsMin * 0.9;
  checks.push(check("length", "Content completeness", 8, lenOk, `${words} words (target from ${wordsMin}).`, "Expand thin sections with practical detail — don't pad.", words >= wordsMin * 0.6 ? 0.5 : 0));
  const faqs = Array.isArray(a.faqs) ? a.faqs.length : 0;
  checks.push(check("faq", "FAQ section", 4, faqs >= 3, `${faqs} FAQ(s).`, "Add 3–5 genuinely asked questions with direct answers.", faqs >= 1 ? 0.5 : 0));

  // Duplicate content against every other article.
  const others = await db.insightArticle.findMany({ where: { NOT: { id: a.id || "" }, status: { notIn: ["REJECTED"] }, language: a.language || "en" }, select: { title: true, body: true, slug: true } });
  let worst = { overlap: 0, title: 0, slug: null };
  for (const o of others) {
    const ov = shingleOverlap(a.body, o.body), ts = similarity(a.title, o.title);
    if (ov > worst.overlap || ts > worst.title) worst = { overlap: Math.max(ov, worst.overlap), title: Math.max(ts, worst.title), slug: o.slug };
  }
  const dupOk = worst.overlap < 0.12 && worst.title < 0.6;
  checks.push(check("duplicate", "Duplicate content", 6, dupOk, dupOk ? "No significant overlap with other articles." : `Overlaps with /blog/${worst.slug} (${Math.round(worst.overlap * 100)}% shared passages, ${Math.round(worst.title * 100)}% similar title).`, "Change the angle or merge with the existing article."));
  if (others.some((o) => o.slug === a.slug)) checks.push(check("slug_unique", "Unique URL", 0, false, "Another article already uses this slug.", "Choose a different slug."));

  if (linkCheck) {
    const broken = linkCheck.filter((l) => !l.ok);
    checks.push(check("broken_links", "Broken links", 4, broken.length === 0, broken.length ? `${broken.length} broken: ${broken.map((b) => b.url).join(", ")}` : `All ${linkCheck.length} links work.`, "Fix or remove the broken links."));
  } else {
    checks.push({ id: "broken_links", label: "Broken links", max: 4, points: 2, status: "warn", message: "Not checked yet.", fix: "Run “Check links”." });
  }
  const sdOk = !!(a.title && a.metaDescription && a.image && faqs >= 1);
  checks.push(check("structured_data", "Structured data", 3, sdOk, sdOk ? "Article, breadcrumb and FAQ markup will be complete." : "Article markup is missing a field (title, description, image or FAQ).", "Fill in the missing fields.", 0.5));

  const max = checks.reduce((s, c) => s + c.max, 0);
  const got = checks.reduce((s, c) => s + c.points, 0);
  return { score: Math.round((got / max) * 100), checks, words, checkedAt: new Date().toISOString() };
}

/** Numbers that look like statistics. Each must appear in the research text. */
function unsupportedNumbers(body, research) {
  const corpus = [
    ...(research?.sources || []).flatMap((s) => [s.title, s.snippet]),
    ...(research?.notes || []).map((n) => n.text),
    research?.companyFacts || "",
  ].join(" ").toLowerCase();
  const found = plainText(body).match(/\b\d[\d,.]*\s?(%|percent|per cent|million|billion|bn|x\b|times)/gi) || [];
  return [...new Set(found)].filter((n) => {
    const core = n.toLowerCase().replace(/\s+/g, "").replace(/percent|percent/, "%").replace(/[,]/g, "");
    const num = core.match(/[\d.]+/)?.[0];
    return num && !corpus.replace(/[,\s]/g, "").includes(num);
  });
}

const REVIEW_SCHEMA = {
  type: "OBJECT",
  properties: {
    intentAlignment: { type: "INTEGER" }, usefulness: { type: "INTEGER" }, originality: { type: "INTEGER" }, clarity: { type: "INTEGER" },
    unsupportedClaims: { type: "ARRAY", items: { type: "STRING" } },
    issues: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["intentAlignment", "usefulness", "originality", "clarity", "unsupportedClaims", "issues"],
};

/**
 * Content quality: deterministic checks (invented-looking numbers, stock AI
 * phrases, repetition) plus an editorial review by Gemini. The review is
 * labelled as AI judgement in the report.
 */
export async function qualityAnalysis(a, { research = null, aiReview = true } = {}) {
  const text = plainText(a.body).toLowerCase();
  const issues = [];
  let det = 100;

  const phrases = AVOID_PHRASES.filter((p) => text.includes(p));
  if (phrases.length) { det -= Math.min(30, phrases.length * 8); issues.push({ severity: "warn", message: `Stock AI phrases: ${phrases.join(", ")}`, fix: "Rewrite these in plain language." }); }

  const nums = research ? unsupportedNumbers(a.body, research) : [];
  if (nums.length) { det -= Math.min(50, nums.length * 20); issues.push({ severity: "fail", message: `Statistics not found in the research sources: ${nums.join(", ")}`, fix: "Remove these numbers or replace them with a sourced figure." }); }

  const sentences = plainText(a.body).split(/(?<=[.!?؟])\s+/).map((s) => s.trim().toLowerCase()).filter((s) => s.length > 30);
  const repeated = sentences.filter((s, i) => sentences.indexOf(s) !== i);
  if (repeated.length) { det -= 15; issues.push({ severity: "warn", message: `${repeated.length} repeated sentence(s).`, fix: "Remove repetition." }); }

  const paras = parseMarkdown(a.body).filter((b) => b.type === "p");
  const longParas = paras.filter((p) => p.text.split(/\s+/).length > 140).length;
  if (longParas) { det -= 5; issues.push({ severity: "warn", message: `${longParas} very long paragraph(s).`, fix: "Break up paragraphs over ~120 words." }); }
  if ((a.removedLinks || []).length) issues.push({ severity: "info", message: `${a.removedLinks.length} link(s) the AI tried to add were removed because they weren't real sources or EMS pages.` });

  let review = null;
  if (aiReview) {
    try {
      const r = await generate({
        temperature: 0.2, maxOutputTokens: 1500, schema: REVIEW_SCHEMA,
        prompt: `You are a demanding editor. Review this article for the search intent "${a.primaryKeyword}" (${research?.topic?.searchIntent || "informational"}). Score 0-10 each: intentAlignment (does it answer what the searcher wants, early?), usefulness (practical, specific, actionable?), originality (fresh angle, not generic?), clarity. List any claims that look unsupported or invented, and the top issues to fix. Be strict.

TITLE: ${a.title}
ARTICLE (Markdown):
${a.body.slice(0, 24000)}`,
      });
      review = r.json;
    } catch (e) {
      issues.push({ severity: "info", message: `AI editorial review skipped: ${e.message}` });
    }
  }
  det = Math.max(0, det);
  let score = det;
  if (review) {
    const ai = ((review.intentAlignment + review.usefulness + review.originality + review.clarity) / 40) * 100;
    score = Math.round(det * 0.4 + ai * 0.6);
    if (review.unsupportedClaims?.length) {
      score = Math.max(0, score - Math.min(20, review.unsupportedClaims.length * 5));
      issues.push({ severity: "warn", message: `Editor flagged possibly unsupported claims: ${review.unsupportedClaims.slice(0, 4).join(" · ")}`, fix: "Support these with a source or remove them." });
    }
    for (const i of (review.issues || []).slice(0, 5)) issues.push({ severity: "info", message: `Editor: ${i}` });
  }
  return { score: Math.round(score), deterministic: det, review, issues, hardFail: nums.length > 0, checkedAt: new Date().toISOString() };
}

/** Issues worth sending back to the writer for a revision pass. */
export function revisionNotes(seo, quality) {
  return [
    ...seo.checks.filter((c) => c.status !== "pass" && c.fix && c.id !== "broken_links").map((c) => `${c.label}: ${c.message} → ${c.fix}`),
    ...quality.issues.filter((i) => i.severity !== "info" && i.fix).map((i) => `${i.message} → ${i.fix}`),
    ...(quality.review?.issues || []).slice(0, 4),
  ];
}

/** Check every link in an article. Internal links against the site; external ones over HTTP. */
export async function checkLinks(article) {
  const site = publicSiteUrl();
  const targets = new Set((await internalLinkTargets({ language: article.language })).map((t) => t.path.replace(/#.*$/, "")));
  const urls = [...new Set([...extractLinks(article.body).map((l) => l.url), ...(article.references || []).map((r) => r.url)])];
  const results = [];
  for (const url of urls) {
    if (url.startsWith("/")) {
      const path = url.replace(/[?#].*$/, "") || "/";
      results.push({ url, ok: path === "/" || targets.has(path), internal: true });
      continue;
    }
    try {
      let res = await fetch(url, { method: "HEAD", redirect: "follow", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "EMS-LinkChecker/1.0 (+" + site + ")" } });
      if (res.status === 405 || res.status === 403) res = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "EMS-LinkChecker/1.0" } });
      // 401/403/429 usually mean "bot blocked", not "gone".
      results.push({ url, ok: res.status < 400 || [401, 403, 429].includes(res.status), status: res.status });
    } catch (e) {
      results.push({ url, ok: false, status: null, error: e.name === "TimeoutError" ? "timeout" : e.message });
    }
  }
  return results;
}
