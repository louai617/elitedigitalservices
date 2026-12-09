import "server-only";
import { db } from "../db";
import { buildResearch } from "./research";
import { postProcess, writeArticle } from "./write";
import { checkLinks, qualityAnalysis, revisionNotes, seoAnalysis } from "./analyze";
import { createCover } from "./images";
import { publishArticle } from "./publish";
import { getSettings } from "./settings";
import { generate } from "./gemini";
import { researchPrompt } from "./research";
import { slugify } from "./text";

async function uniqueSlug(slug, excludeId = null) {
  let s = slug || "article", n = 1;
  while (await db.insightArticle.findFirst({ where: { slug: s, ...(excludeId && { NOT: { id: excludeId } }) }, select: { id: true } })) s = `${slug}-${++n}`;
  return s;
}

/**
 * Generate one article from a topic. Resumable: each finished step is saved
 * in `progress`, so a restart or a quota pause continues where it stopped.
 */
export async function runGenerate(job, { save, log }) {
  const settings = await getSettings();
  const p = job.progress || {};
  const topic = await db.seoTopic.findUnique({ where: { id: job.payload.topicId }, include: { category: true } });
  if (!topic) throw Object.assign(new Error("Topic no longer exists."), { permanent: true });
  if (topic.status !== "GENERATING") await db.seoTopic.update({ where: { id: topic.id }, data: { status: "GENERATING" } });

  if (!p.research) {
    await save({ step: "research" });
    p.research = await buildResearch(topic, { log });
    if (!p.research.sources.length) throw Object.assign(new Error("No usable sources for this topic — not writing an article without research."), { permanent: true });
    await save({ progress: p });
    await log("info", `Research ready: ${p.research.sources.length} sources, ${p.research.notes.length} verified notes`);
  }

  if (!p.draft) {
    await save({ step: "write" });
    const { draft, model } = await writeArticle(p.research, { category: topic.category, wordsMin: settings.wordsMin, wordsMax: settings.wordsMax });
    p.draft = draft; p.model = model; p.revisions = 0;
    await save({ progress: p });
    await log("info", `Draft written by ${model}: ${draft.wordCount} words${draft.removedLinks.length ? `, ${draft.removedLinks.length} unverified link(s) removed` : ""}`);
  }

  if (!p.articleId) {
    await save({ step: "save" });
    const label = topic.category?.[topic.language === "ar" ? "nameAr" : "name"] || topic.category?.name || "Insights";
    const slug = await uniqueSlug(p.draft.slug);
    const image = await createCover({ slug, title: p.draft.title }, label).catch(() => null);
    const { removedLinks, headings, ...fields } = p.draft;
    const a = await db.insightArticle.create({
      data: {
        ...fields, slug, image, status: "DRAFT", translationGroup: job.payload.translationGroup || `g_${topic.id}`,
        research: p.research, categoryId: topic.categoryId, topicId: topic.id,
        generatedBy: { model: p.model, at: new Date().toISOString(), jobId: job.id },
      },
    });
    p.articleId = a.id;
    await save({ progress: p });
  }

  if (!p.analyzed) {
    await save({ step: "analyze" });
    let a = await db.insightArticle.findUnique({ where: { id: p.articleId } });
    const links = await checkLinks(a);
    let seo = await seoAnalysis(a, { wordsMin: settings.wordsMin, linkCheck: links });
    let quality = await qualityAnalysis({ ...a, removedLinks: p.draft.removedLinks }, { research: p.research });
    await log("info", `Checks: SEO ${seo.score}, quality ${quality.score}`);

    // One revision pass if it falls short — then stop spending quota.
    if ((seo.score < settings.minSeoScore || quality.score < settings.minQualityScore || quality.hardFail) && (p.revisions || 0) < 1) {
      await save({ step: "revise" });
      const notes = revisionNotes(seo, quality);
      const { draft } = await writeArticle(p.research, { category: topic.category, wordsMin: settings.wordsMin, wordsMax: settings.wordsMax, revisionNotes: notes, previous: a.body });
      p.revisions = 1;
      const { removedLinks, headings, slug, ...fields } = draft;
      a = await db.insightArticle.update({ where: { id: a.id }, data: fields });
      seo = await seoAnalysis(a, { wordsMin: settings.wordsMin, linkCheck: await checkLinks(a) });
      quality = await qualityAnalysis({ ...a, removedLinks }, { research: p.research });
      await log("info", `After revision: SEO ${seo.score}, quality ${quality.score}`);
    }
    await db.insightArticle.update({ where: { id: a.id }, data: { seoScore: seo.score, qualityScore: quality.score, seoReport: seo, qualityReport: quality } });
    p.analyzed = true; p.seo = seo.score; p.quality = quality.score; p.hardFail = quality.hardFail;
    await save({ progress: p });
  }

  await save({ step: "finalize" });
  const passes = p.seo >= settings.minSeoScore && p.quality >= settings.minQualityScore && !p.hardFail;
  const manualRequest = job.payload.requestedBy && settings.mode !== "automatic";
  let outcome;
  if (settings.mode === "automatic" && passes && !manualRequest) {
    outcome = await publishArticle(p.articleId);
  } else {
    await db.insightArticle.update({ where: { id: p.articleId }, data: { status: "AWAITING_APPROVAL" } });
    await db.seoTopic.update({ where: { id: topic.id }, data: { status: "AWAITING_APPROVAL" } });
    outcome = settings.mode === "automatic" ? "held for review (below quality thresholds)" : "awaiting approval";
  }
  await log("info", `Article ${outcome}`);

  // Arabic version, always reviewed by a person before it goes live unless it clears the bar.
  if (settings.autoTranslate && settings.languages.ar && topic.language === "en") {
    await db.automationJob.upsert({ where: { runKey: `translate:${p.articleId}` }, create: { type: "translate", runKey: `translate:${p.articleId}`, payload: { articleId: p.articleId } }, update: {} });
  }
  return { articleId: p.articleId, outcome, seo: p.seo, quality: p.quality };
}

const TRANSLATE_SCHEMA = {
  type: "OBJECT",
  properties: {
    title: { type: "STRING" }, seoTitle: { type: "STRING" }, metaDescription: { type: "STRING" }, slug: { type: "STRING" }, excerpt: { type: "STRING" },
    body: { type: "STRING" }, primaryKeyword: { type: "STRING" }, secondaryKeywords: { type: "ARRAY", items: { type: "STRING" } }, tags: { type: "ARRAY", items: { type: "STRING" } },
    faqs: { type: "ARRAY", items: { type: "OBJECT", properties: { question: { type: "STRING" }, answer: { type: "STRING" } }, required: ["question", "answer"] } },
    imageAlt: { type: "STRING" }, ogTitle: { type: "STRING" }, ogDescription: { type: "STRING" }, referenceIds: { type: "ARRAY", items: { type: "INTEGER" } }, imagePrompt: { type: "STRING" },
  },
  required: ["title", "seoTitle", "metaDescription", "slug", "excerpt", "body", "primaryKeyword", "secondaryKeywords", "tags", "faqs", "imageAlt", "ogTitle", "ogDescription", "referenceIds", "imagePrompt"],
};

/** Localised Arabic edition of an English article (not a literal translation). */
export async function runTranslate(job, { save, log }) {
  const settings = await getSettings();
  const src = await db.insightArticle.findUnique({ where: { id: job.payload.articleId }, include: { category: true } });
  if (!src) throw Object.assign(new Error("Source article no longer exists."), { permanent: true });
  const exists = await db.insightArticle.findFirst({ where: { translationGroup: src.translationGroup, language: "ar" } });
  if (exists) return { articleId: exists.id, outcome: "already exists" };
  const research = { ...(src.research || {}), topic: { ...(src.research?.topic || {}), language: "ar", primaryKeyword: src.primaryKeyword } };
  await save({ step: "localise" });
  const r = await generate({
    schema: TRANSLATE_SCHEMA,
    temperature: 0.5,
    system: "You are a senior Arabic editor in Doha. You localise business articles into natural Modern Standard Arabic for readers in Qatar and the GCC. You never invent facts, numbers or sources.",
    prompt: `${researchPrompt(research)}

Localise the English article below into Arabic. Do not translate word for word: rewrite it the way a Gulf business publication would, with Arabic-native headings, examples that make sense locally, and the Arabic search phrasing people in Qatar actually use for this topic (choose a natural Arabic primary keyword). Keep the same facts, the same source links (exact URLs) and the same internal links. Same Markdown structure rules: no H1, "## "/"### " headings, lists where useful. Slug: Arabic words separated by hyphens.

ENGLISH ARTICLE
Title: ${src.title}
Body:
${src.body}

FAQs:
${(src.faqs || []).map((f) => `Q: ${f.question}\nA: ${f.answer}`).join("\n")}`,
  });
  const draft = postProcess(r.json, { ...research, internalLinks: research.internalLinks || [], sources: research.sources || [] });
  draft.primaryKeyword = String(r.json.primaryKeyword || src.primaryKeyword).trim();
  const slug = await uniqueSlug(slugify(r.json.slug || r.json.title) || `${src.slug}-ar`);
  const { removedLinks, headings, ...fields } = draft;
  const image = await createCover({ slug, title: draft.title }, src.category?.nameAr || src.category?.name || "رؤى").catch(() => src.image);
  const a = await db.insightArticle.create({
    data: { ...fields, slug, image, language: "ar", status: "DRAFT", translationGroup: src.translationGroup, research, categoryId: src.categoryId, topicId: src.topicId, generatedBy: { model: r.model, at: new Date().toISOString(), translatedFrom: src.id } },
  });
  const seo = await seoAnalysis(a, { wordsMin: Math.round(settings.wordsMin * 0.8), linkCheck: await checkLinks(a) });
  const quality = await qualityAnalysis({ ...a, removedLinks }, { research });
  const passes = seo.score >= settings.minSeoScore && quality.score >= settings.minQualityScore && !quality.hardFail;
  await db.insightArticle.update({ where: { id: a.id }, data: { seoScore: seo.score, qualityScore: quality.score, seoReport: seo, qualityReport: quality, status: "AWAITING_APPROVAL" } });
  // Translations are published automatically only in automatic mode, only if the English one is live, and only when they clear the bar.
  let outcome = "awaiting approval";
  if (settings.mode === "automatic" && passes && src.status === "PUBLISHED") outcome = await publishArticle(a.id);
  await log("info", `Arabic edition ${outcome} (SEO ${seo.score}, quality ${quality.score})`);
  return { articleId: a.id, outcome };
}
