import "server-only";
import { db } from "../db";

/** Tell the website to refresh Insights now (sitemap, RSS and pages included). */
export async function refreshWebsite() {
  const url = process.env.WEBSITE_INSIGHTS_REVALIDATE_URL || (process.env.WEBSITE_REVALIDATE_URL || "").replace(/revalidate-portfolio$/, "revalidate-insights");
  const secret = process.env.PORTFOLIO_REVALIDATE_SECRET;
  if (!url || !secret) return false;
  try {
    const res = await fetch(url, { method: "POST", headers: { "x-revalidate-secret": secret }, signal: AbortSignal.timeout(8000) });
    return res.ok;
  } catch {
    return false;
  }
}

export async function publishArticle(id, { at = null } = {}) {
  const a = await db.insightArticle.findUnique({ where: { id } });
  if (!a) throw new Error("Article not found.");
  if (!a.body?.trim() || !a.title || !a.slug) throw new Error("This article is incomplete and can't be published.");
  const now = new Date();
  if (at && at > now) {
    await db.insightArticle.update({ where: { id }, data: { status: "SCHEDULED", scheduledFor: at } });
    return "scheduled";
  }
  await db.insightArticle.update({
    where: { id },
    data: { status: "PUBLISHED", scheduledFor: null, publishedAt: a.publishedAt || now, contentUpdatedAt: a.contentUpdatedAt || a.publishedAt || now },
  });
  if (a.topicId) await db.seoTopic.update({ where: { id: a.topicId }, data: { status: "PUBLISHED" } }).catch(() => {});
  await refreshWebsite();
  return "published";
}

/** Scheduled articles whose time has come. */
export async function publishDue() {
  const due = await db.insightArticle.findMany({ where: { status: "SCHEDULED", scheduledFor: { lte: new Date() } }, select: { id: true } });
  for (const d of due) await publishArticle(d.id);
  return due.length;
}

/**
 * Has the content meaningfully changed? Small edits (typos, a link) don't
 * move dateModified; real updates do.
 */
export function meaningfulChange(before, after) {
  if (!before) return true;
  const a = new Set(String(before).split(/\s+/)), b = String(after).split(/\s+/);
  const changed = b.filter((w) => !a.has(w)).length;
  return changed / Math.max(b.length, 1) > 0.03;
}
