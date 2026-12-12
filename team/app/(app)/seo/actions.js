"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCan, str } from "@/lib/guard";
import { queueNow, ensureSeeded, kick } from "@/lib/seo/jobs";
import { getSettings, saveSettings, setSecret, deleteSecret } from "@/lib/seo/settings";
import { canEncrypt } from "@/lib/seo/crypto";
import { testGemini } from "@/lib/seo/gemini";
import { disconnectGoogle } from "@/lib/seo/google";
import { listSites } from "@/lib/seo/gsc";
import { checkLinks, qualityAnalysis, seoAnalysis } from "@/lib/seo/analyze";
import { meaningfulChange, publishArticle, refreshWebsite } from "@/lib/seo/publish";
import { applyRevision } from "@/lib/seo/refresh";
import { addTopicManually, rescoreTopics } from "@/lib/seo/discover";
import { parseLocalDateTime } from "@/lib/dates";
import { plainText, readingTime, slugify, wordCount } from "@/lib/seo/text";
import { log } from "@/lib/seo/log";

const done = (...paths) => paths.forEach((p) => revalidatePath(p));

// ------------------------------------------------------------------ runs
export async function runDailyNow() {
  const me = await requireCan("manageSeo");
  await ensureSeeded();
  await queueNow("daily", {}, me);
  done("/seo", "/seo/jobs");
}
export async function discoverNow() {
  const me = await requireCan("manageSeo");
  await ensureSeeded();
  await queueNow("discover", {}, me);
  done("/seo/topics", "/seo/jobs");
}

// ---------------------------------------------------------------- topics
export async function generateFromTopic(fd) {
  const me = await requireCan("manageSeo");
  const id = String(fd.get("id"));
  await db.seoTopic.update({ where: { id }, data: { status: "SELECTED" } });
  await queueNow("generate", { topicId: id }, me);
  done("/seo/topics", "/seo/jobs");
}
export async function setTopicStatus(fd) {
  await requireCan("manageSeo");
  const status = fd.get("status") === "REJECTED" ? "REJECTED" : "DISCOVERED";
  await db.seoTopic.update({ where: { id: String(fd.get("id")) }, data: { status, rejectionReason: status === "REJECTED" ? str(fd, "reason") || "Rejected by an editor" : null } });
  done("/seo/topics");
}
export async function addTopic(fd) {
  await requireCan("manageSeo");
  const title = str(fd, "title"), keyword = str(fd, "keyword");
  if (!title || !keyword) throw new Error("Title and keyword are required.");
  await addTopicManually({ title, primaryKeyword: keyword, categoryId: str(fd, "categoryId"), language: str(fd, "language") || "en", source: str(fd, "source") || "manual", impressions: Number(fd.get("impressions")) || null });
  done("/seo/topics", "/seo/analytics");
}
export async function rescoreNow() {
  await requireCan("manageSeo");
  await rescoreTopics();
  done("/seo/topics");
}

// -------------------------------------------------------------- articles
async function analyse(id) {
  const s = await getSettings();
  const a = await db.insightArticle.findUnique({ where: { id } });
  const seo = await seoAnalysis(a, { wordsMin: a.language === "ar" ? Math.round(s.wordsMin * 0.8) : s.wordsMin, linkCheck: await checkLinks(a) });
  const quality = await qualityAnalysis(a, { research: a.research, aiReview: false });
  // Keep the last AI editorial review; rerunning it costs quota.
  const prevReview = a.qualityReport?.review;
  const q = prevReview ? { ...quality, review: prevReview, score: Math.round(quality.deterministic * 0.4 + ((prevReview.intentAlignment + prevReview.usefulness + prevReview.originality + prevReview.clarity) / 40) * 100 * 0.6) } : quality;
  await db.insightArticle.update({ where: { id }, data: { seoScore: seo.score, qualityScore: q.score, seoReport: seo, qualityReport: q } });
}

export async function saveArticle(_prev, fd) {
  const me = await requireCan("manageSeo");
  const id = String(fd.get("id"));
  const a = await db.insightArticle.findUnique({ where: { id } });
  if (!a) return { error: "Not found." };
  const slug = slugify(str(fd, "slug") || a.slug);
  if (slug !== a.slug && (await db.insightArticle.findFirst({ where: { slug, NOT: { id } } }))) return { error: "Another article already uses that URL." };
  if (a.status === "PUBLISHED" && slug !== a.slug) return { error: "This article is live — keep its URL so links and rankings aren't lost." };
  let faqs;
  try {
    faqs = JSON.parse(String(fd.get("faqs") || "[]")).filter((f) => f.question?.trim() && f.answer?.trim());
  } catch {
    return { error: "FAQs couldn't be read." };
  }
  const body = String(fd.get("body") || "").replace(/\r/g, "");
  const words = wordCount(body);
  const list = (k) => String(fd.get(k) || "").split(",").map((x) => x.trim()).filter(Boolean);
  const changed = a.status === "PUBLISHED" && meaningfulChange(a.body, body);
  await db.insightArticle.update({
    where: { id },
    data: {
      title: str(fd, "title") || a.title, seoTitle: str(fd, "seoTitle") || a.seoTitle, metaDescription: str(fd, "metaDescription") || "",
      excerpt: str(fd, "excerpt") || "", slug, body, faqs, primaryKeyword: (str(fd, "primaryKeyword") || a.primaryKeyword).toLowerCase(),
      secondaryKeywords: list("secondaryKeywords"), tags: list("tags"), imageAlt: str(fd, "imageAlt"), ogTitle: str(fd, "ogTitle"), ogDescription: str(fd, "ogDescription"),
      categoryId: str(fd, "categoryId"), wordCount: words, readingTime: readingTime(words, a.language), author: str(fd, "author") || a.author,
      ...(changed && { contentUpdatedAt: new Date() }),
    },
  });
  await db.articleRevision.create({ data: { articleId: id, kind: "edit", status: "applied", summary: `Edited by ${me.name}`, before: { title: a.title, body: a.body }, appliedAt: new Date(), createdBy: me.name } });
  await analyse(id);
  if (a.status === "PUBLISHED") await refreshWebsite();
  done(`/seo/articles/${id}`, "/seo/articles");
  return { ok: changed ? "Saved — published version updated (last-updated date moved)." : "Saved." };
}

export async function reanalyse(fd) {
  await requireCan("manageSeo");
  await analyse(String(fd.get("id")));
  done(`/seo/articles/${fd.get("id")}`);
}

export async function publishNow(fd) {
  const me = await requireCan("manageSeo");
  const id = String(fd.get("id"));
  await publishArticle(id);
  await log(null, "info", `${me.name} published an article`, { id });
  done(`/seo/articles/${id}`, "/seo/articles", "/seo");
}
export async function scheduleArticle(fd) {
  await requireCan("manageSeo");
  const id = String(fd.get("id"));
  const at = parseLocalDateTime(str(fd, "at"));
  if (!at || at < new Date()) throw new Error("Pick a future date and time.");
  await publishArticle(id, { at });
  done(`/seo/articles/${id}`, "/seo/articles");
}
export async function setArticleStatus(fd) {
  const me = await requireCan("manageSeo");
  const id = String(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["REJECTED", "ARCHIVED", "DRAFT", "AWAITING_APPROVAL"].includes(status)) throw new Error("Bad status.");
  const a = await db.insightArticle.update({ where: { id }, data: { status, scheduledFor: null, ...(status === "REJECTED" && { rejectionReason: str(fd, "reason") || `Rejected by ${me.name}` }) } });
  if (status === "REJECTED" && a.topicId) await db.seoTopic.update({ where: { id: a.topicId }, data: { status: "REJECTED", rejectionReason: "Article rejected" } }).catch(() => {});
  await refreshWebsite();
  done(`/seo/articles/${id}`, "/seo/articles");
}
export async function deleteArticle(fd) {
  await requireCan("manageSeoSettings");
  await db.insightArticle.delete({ where: { id: String(fd.get("id")) } });
  await refreshWebsite();
  redirect("/seo/articles");
}
export async function regenerate(fd) {
  const me = await requireCan("manageSeo");
  const a = await db.insightArticle.findUnique({ where: { id: String(fd.get("id")) } });
  if (!a?.topicId) throw new Error("This article has no topic to regenerate from — edit it or use Refresh.");
  if (a.status === "PUBLISHED") throw new Error("Live articles are updated through Refresh, so their URL is kept.");
  await db.insightArticle.update({ where: { id: a.id }, data: { status: "ARCHIVED" } });
  await queueNow("generate", { topicId: a.topicId, translationGroup: a.translationGroup }, me);
  redirect("/seo/jobs");
}
export async function translate(fd) {
  const me = await requireCan("manageSeo");
  await queueNow("translate", { articleId: String(fd.get("id")) }, me);
  redirect("/seo/jobs");
}

// --------------------------------------------------------------- refresh
export async function scanRefresh() {
  const me = await requireCan("manageSeo");
  await queueNow("refresh_scan", {}, me);
  done("/seo/refresh", "/seo/jobs");
}
export async function draftRefreshNow(fd) {
  const me = await requireCan("manageSeo");
  await queueNow("refresh_draft", { revisionId: String(fd.get("id")) }, me);
  done("/seo/refresh", "/seo/jobs");
}
export async function applyRefresh(fd) {
  const me = await requireCan("manageSeo");
  await applyRevision(String(fd.get("id")), me.name);
  done("/seo/refresh");
}
export async function dismissRefresh(fd) {
  await requireCan("manageSeo");
  await db.articleRevision.update({ where: { id: String(fd.get("id")) }, data: { status: "dismissed" } });
  done("/seo/refresh");
}

// -------------------------------------------------------------- settings
export async function saveSeoSettings(_prev, fd) {
  await requireCan("manageSeoSettings");
  const n = (k, min, max) => Math.max(min, Math.min(max, Number(fd.get(k)) || 0));
  const weights = Object.fromEntries(["demand", "relevance", "intent", "momentum", "competition", "freshness"].map((k) => [k, n(`w_${k}`, 0, 100)]));
  if (Object.values(weights).every((w) => w === 0)) return { error: "At least one scoring weight must be above zero." };
  const time = str(fd, "publishTime") || "08:00";
  if (!/^\d{2}:\d{2}$/.test(time)) return { error: "Publishing time must be HH:MM." };
  const tz = str(fd, "timezone") || "Asia/Qatar";
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); } catch { return { error: "Unknown timezone." }; }
  const wordsMin = n("wordsMin", 400, 5000), wordsMax = Math.max(wordsMin + 100, n("wordsMax", 500, 6000));
  await saveSettings({
    mode: ["automatic", "approval", "manual"].includes(fd.get("mode")) ? fd.get("mode") : "approval",
    dailyLimit: n("dailyLimit", 0, 5), publishTime: time, timezone: tz,
    languages: { en: fd.get("lang_en") === "on", ar: fd.get("lang_ar") === "on" },
    autoTranslate: fd.get("autoTranslate") === "on",
    countries: String(fd.get("countries") || "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)),
    primaryCountry: (str(fd, "primaryCountry") || "QA").toUpperCase().slice(0, 2),
    categories: fd.getAll("categories").map(String),
    minSeoScore: n("minSeoScore", 0, 100), minQualityScore: n("minQualityScore", 0, 100), minTopicScore: n("minTopicScore", 0, 100),
    wordsMin, wordsMax, topicsPerDay: n("topicsPerDay", 10, 50), weights,
    searchLedShare: n("searchLedShare", 0, 100),
    industries: String(fd.get("industries") || "").split(/\n|,/).map((s) => s.trim()).filter(Boolean),
    calendar: String(fd.get("calendar") || "").trim() || null,
    companyFacts: String(fd.get("companyFacts") || "").slice(0, 4000),
    gemini: { model: str(fd, "model") || "gemini-3.5-flash-lite", fallbackModel: str(fd, "fallbackModel") || "", grounding: fd.get("grounding") === "on", minIntervalMs: n("minIntervalMs", 1000, 60000), dailyRequestLimit: n("dailyRequestLimit", 10, 10000) },
    refresh: { enabled: fd.get("refreshEnabled") === "on", staleMonths: n("staleMonths", 1, 36) },
  });
  done("/seo/settings", "/seo");
  return { ok: "Settings saved." };
}

async function secret(provider, value, opts) {
  if (!canEncrypt()) throw new Error("SEO_ENCRYPTION_KEY isn't set on the server — re-run team-setup.sh.");
  await setSecret(provider, value, opts);
}
export async function saveGeminiKey(fd) {
  await requireCan("manageSeoSettings");
  const key = str(fd, "apiKey");
  if (key) await secret("gemini", { apiKey: key });
  done("/seo/settings");
}
export async function removeGeminiKey() {
  await requireCan("manageSeoSettings");
  await deleteSecret("gemini");
  done("/seo/settings");
}
export async function testGeminiAction(_prev) {
  await requireCan("manageSeoSettings");
  try {
    const r = await testGemini();
    return { ok: `Gemini works (${r.model}).` };
  } catch (e) {
    return { error: e.message };
  }
}
export async function saveGoogleClient(fd) {
  await requireCan("manageSeoSettings");
  const clientId = str(fd, "clientId"), clientSecret = str(fd, "clientSecret");
  if (!clientId || !clientSecret) throw new Error("Both the client ID and secret are needed.");
  await secret("google_client", { clientId, clientSecret });
  done("/seo/settings");
}
export async function disconnectGoogleAction() {
  await requireCan("manageSeoSettings");
  await disconnectGoogle();
  done("/seo/settings");
}
export async function chooseGscSite(fd) {
  await requireCan("manageSeoSettings");
  const site = str(fd, "site");
  const sites = await listSites();
  if (!sites.includes(site)) throw new Error("That property isn't in your Search Console account.");
  await saveSettings({ gscSiteUrl: site });
  done("/seo/settings");
}
export async function syncGscNow() {
  const me = await requireCan("manageSeo");
  await queueNow("gsc_sync", {}, me);
  done("/seo/analytics", "/seo/jobs");
}
export async function saveAdsConfig(fd) {
  await requireCan("manageSeoSettings");
  await secret("google_ads", { developerToken: str(fd, "developerToken"), customerId: str(fd, "customerId"), loginCustomerId: str(fd, "loginCustomerId") });
  done("/seo/settings");
}
export async function saveReddit(fd) {
  await requireCan("manageSeoSettings");
  await secret("reddit", { clientId: str(fd, "clientId"), clientSecret: str(fd, "clientSecret") });
  done("/seo/settings");
}

export async function addSource(fd) {
  await requireCan("manageSeoSettings");
  const kind = String(fd.get("kind")), name = str(fd, "name"), value = str(fd, "value");
  if (!["google_trends", "google_news", "rss", "reddit"].includes(kind) || !name || !value) throw new Error("Fill in every field.");
  if (kind === "rss" && !/^https:\/\//.test(value)) throw new Error("Feeds must be https:// URLs.");
  await db.researchSource.create({ data: { kind, name, value } });
  done("/seo/settings");
}
export async function toggleSource(fd) {
  await requireCan("manageSeoSettings");
  await db.researchSource.update({ where: { id: String(fd.get("id")) }, data: { enabled: fd.get("enabled") === "true" } });
  done("/seo/settings");
}
export async function deleteSource(fd) {
  await requireCan("manageSeoSettings");
  await db.researchSource.delete({ where: { id: String(fd.get("id")) } });
  done("/seo/settings");
}

export async function saveCategory(fd) {
  await requireCan("manageSeoSettings");
  const id = str(fd, "id"), name = str(fd, "name");
  if (!name) throw new Error("Name is required.");
  const data = {
    name, nameAr: str(fd, "nameAr"), slug: slugify(str(fd, "slug") || name),
    themes: String(fd.get("themes") || "").split(/\n|,/).map((t) => t.trim()).filter(Boolean),
    services: fd.getAll("services").map(String), enabled: fd.get("enabled") === "on",
  };
  data.description = data.themes.join(", ");
  if (id) await db.insightCategory.update({ where: { id }, data });
  else await db.insightCategory.create({ data: { ...data, sortOrder: await db.insightCategory.count() } });
  await refreshWebsite();
  done("/seo/settings");
}
export async function deleteCategory(fd) {
  await requireCan("manageSeoSettings");
  await db.insightCategory.delete({ where: { id: String(fd.get("id")) } });
  await refreshWebsite();
  done("/seo/settings");
}

// ------------------------------------------------------------------ jobs
export async function retryJob(fd) {
  await requireCan("manageSeo");
  await db.automationJob.update({ where: { id: String(fd.get("id")) }, data: { status: "queued", nextRunAt: new Date(), attempts: 0, error: null } });
  kick();
  done("/seo/jobs");
}
export async function cancelJob(fd) {
  await requireCan("manageSeo");
  await db.automationJob.updateMany({ where: { id: String(fd.get("id")), status: { in: ["queued", "waiting"] } }, data: { status: "cancelled", finishedAt: new Date() } });
  done("/seo/jobs");
}
