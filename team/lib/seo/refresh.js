import "server-only";
import { db } from "../db";
import { checkLinks, qualityAnalysis, seoAnalysis } from "./analyze";
import { articleMetrics, opportunities } from "./gsc";
import { buildResearch } from "./research";
import { writeArticle } from "./write";
import { getSettings } from "./settings";
import { meaningfulChange, refreshWebsite } from "./publish";
import { plainText, similarity } from "./text";

/**
 * Content refresh: find published articles that need attention, propose an
 * AI update with the reasons, and apply it only when a person approves.
 * URLs never change; dateModified only moves on a meaningful content change.
 */
export async function scanForRefresh({ log = async () => {} } = {}) {
  const settings = await getSettings();
  const articles = await db.insightArticle.findMany({ where: { status: "PUBLISHED" } });
  const metrics = await articleMetrics(28).catch(() => new Map());
  const opp = await opportunities().catch(() => null);
  let created = 0;

  for (const a of articles) {
    const open = await db.articleRevision.findFirst({ where: { articleId: a.id, kind: "refresh", status: "proposed" } });
    if (open) continue;
    const reasons = [];
    const path = `/blog/${a.slug}`;
    const age = (Date.now() - new Date(a.contentUpdatedAt || a.publishedAt)) / (30 * 864e5);
    if (age >= settings.refresh.staleMonths) reasons.push({ kind: "outdated", message: `Not updated for ${Math.floor(age)} months — facts, tools and examples may have changed.` });

    const links = await checkLinks(a);
    const broken = links.filter((l) => !l.ok);
    if (broken.length) reasons.push({ kind: "broken_links", message: `${broken.length} broken link(s): ${broken.map((b) => b.url).join(", ")}` });

    const m = metrics.get(path);
    if (m && m.impressions >= 100 && m.ctr < 0.01) reasons.push({ kind: "low_ctr", message: `${m.impressions} impressions but ${(m.ctr * 100).toFixed(1)}% CTR in 28 days — the title and meta description aren't earning clicks.` });
    const samePage = (u) => { try { return decodeURIComponent(new URL(u).pathname) === decodeURIComponent(path); } catch { return false; } };
    const dec = opp?.declining.find((d) => samePage(d.page));
    if (dec) reasons.push({ kind: "declining", message: `Clicks fell from ${dec.before} to ${dec.after} (two-week comparison).` });

    // Search queries that bring impressions to this page but aren't answered in it.
    const qs = await db.searchMetric.groupBy({ by: ["query"], where: { dimension: "page_query", page: { endsWith: path }, date: { gte: new Date(Date.now() - 30 * 864e5) } }, _sum: { impressions: true }, orderBy: { _sum: { impressions: "desc" } }, take: 15 });
    const text = plainText(a.body).toLowerCase();
    const missing = qs.filter((q) => q._sum.impressions >= 10 && !q.query.split(/\s+/).every((w) => text.includes(w)) && similarity(q.query, a.primaryKeyword) < 0.8).map((q) => q.query).slice(0, 5);
    if (missing.length) reasons.push({ kind: "new_questions", message: `Searchers also look for: ${missing.join("; ")}`, queries: missing });

    if (reasons.length) {
      await db.articleRevision.create({ data: { articleId: a.id, kind: "refresh", status: "proposed", reasons, summary: reasons.map((r) => r.kind).join(", ") } });
      created++;
    }
  }
  await log("info", `Refresh scan: ${articles.length} articles checked, ${created} need attention`);
  return { checked: articles.length, proposals: created };
}

/** Write the updated version for a proposal (kept as a draft until approved). */
export async function draftRefresh(revisionId, { log = async () => {} } = {}) {
  const settings = await getSettings();
  const rev = await db.articleRevision.findUnique({ where: { id: revisionId }, include: { article: { include: { topic: true, category: true } } } });
  if (!rev || rev.status !== "proposed") throw Object.assign(new Error("Proposal not found or already handled."), { permanent: true });
  const a = rev.article;
  const topic = a.topic || { title: a.title, primaryKeyword: a.primaryKeyword, secondaryKeywords: a.secondaryKeywords, questions: [], language: a.language, location: settings.primaryCountry, sources: a.references };
  const research = await buildResearch({ ...topic, sources: [...(a.references || []), ...(Array.isArray(topic.sources) ? topic.sources : [])] }, { log });
  const extraQs = (rev.reasons || []).flatMap((r) => r.queries || []);
  research.questions = [...new Set([...(research.questions || []), ...extraQs])];
  const notes = [
    "This is an UPDATE of a published article. Keep the same topic, angle and slug; keep what is still accurate.",
    ...(rev.reasons || []).map((r) => r.message),
    "Replace anything outdated with current, sourced information. Remove broken links.",
  ];
  const { draft } = await writeArticle(research, { category: a.category, wordsMin: settings.wordsMin, wordsMax: settings.wordsMax, revisionNotes: notes, previous: a.body });
  const after = { title: draft.title, seoTitle: draft.seoTitle, metaDescription: draft.metaDescription, excerpt: draft.excerpt, body: draft.body, faqs: draft.faqs, references: draft.references, secondaryKeywords: draft.secondaryKeywords, wordCount: draft.wordCount, readingTime: draft.readingTime };
  const seo = await seoAnalysis({ ...a, ...after }, { wordsMin: settings.wordsMin });
  const quality = await qualityAnalysis({ ...a, ...after, removedLinks: draft.removedLinks }, { research, aiReview: false });
  await db.articleRevision.update({
    where: { id: rev.id },
    data: { before: { title: a.title, seoTitle: a.seoTitle, metaDescription: a.metaDescription, excerpt: a.excerpt, body: a.body, faqs: a.faqs, references: a.references }, after: { ...after, research, seoScore: seo.score, qualityScore: quality.score, seoReport: seo, qualityReport: quality } },
  });
  await log("info", `Refresh draft ready for "${a.title}" (SEO ${seo.score}, quality ${quality.score})`);
  return { revisionId: rev.id };
}

export async function applyRevision(revisionId, userName) {
  const rev = await db.articleRevision.findUnique({ where: { id: revisionId }, include: { article: true } });
  if (!rev?.after || rev.status !== "proposed") throw new Error("Nothing to apply.");
  const { research, seoScore, qualityScore, seoReport, qualityReport, ...fields } = rev.after;
  const changed = meaningfulChange(rev.article.body, fields.body);
  await db.$transaction([
    db.insightArticle.update({
      where: { id: rev.articleId },
      data: { ...fields, ...(research && { research }), seoScore, qualityScore, seoReport, qualityReport, ...(changed && { contentUpdatedAt: new Date() }) },
    }),
    db.articleRevision.update({ where: { id: rev.id }, data: { status: "applied", appliedAt: new Date(), createdBy: userName } }),
  ]);
  await refreshWebsite();
  return { changed };
}
