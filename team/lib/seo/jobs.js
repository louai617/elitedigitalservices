import "server-only";
import { db } from "../db";
import { log, notify } from "./log";
import { getSettings } from "./settings";
import { GeminiError } from "./gemini";
import { discoverTopics } from "./discover";
import { runGenerate, runTranslate } from "./pipeline";
import { draftRefresh, scanForRefresh } from "./refresh";
import { syncSearchConsole } from "./gsc";
import { googleStatus } from "./google";
import { publishDue } from "./publish";
import { DEFAULT_SOURCES } from "./sources";
import { DEFAULT_CATEGORIES } from "./site";
import { similarity } from "./text";

/**
 * Background automation. A cron entry on the server calls /api/seo/tick every
 * 10 minutes; each tick:
 *   - re-queues jobs whose worker died (expired lock)
 *   - creates today's scheduled jobs (one per day — runKey is unique)
 *   - publishes scheduled articles that are due
 *   - runs queued jobs one at a time, within a time budget
 * Nothing depends on a browser being open, and a restart loses nothing.
 */
const LOCK_MS = 20 * 60 * 1000;

export async function ensureSeeded() {
  if ((await db.insightCategory.count()) === 0) {
    await db.insightCategory.createMany({ data: DEFAULT_CATEGORIES.map((c, i) => ({ ...c, sortOrder: i, description: c.themes.join(", ") })) });
  }
  if ((await db.researchSource.count()) === 0) {
    await db.researchSource.createMany({ data: DEFAULT_SOURCES.map((s) => ({ enabled: true, ...s })) });
  }
}

/** Local date and HH:MM in the configured timezone. */
function localNow(tz) {
  const now = new Date();
  const date = now.toLocaleDateString("en-CA", { timeZone: tz });
  const time = now.toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });
  const weekday = now.toLocaleDateString("en-US", { timeZone: tz, weekday: "short" });
  return { date, time, weekday };
}

async function enqueue(type, runKey, payload = {}, createdBy = null) {
  try {
    return await db.automationJob.create({ data: { type, runKey, payload, createdBy } });
  } catch (e) {
    if (e.code === "P2002") return null; // already exists: this run was created before
    throw e;
  }
}

export async function scheduleDueJobs() {
  const s = await getSettings();
  const { date, time, weekday } = localNow(s.timezone || "Asia/Qatar");
  const due = time >= (s.publishTime || "08:00");
  if (due && s.mode !== "manual") await enqueue("daily", `daily:${date}`, { date });
  if (due && (await googleStatus()).connected && s.gscSiteUrl) await enqueue("gsc_sync", `gsc_sync:${date}`);
  if (due && s.refresh.enabled && weekday === "Mon") await enqueue("refresh_scan", `refresh_scan:${date}`);
}

async function claim() {
  const now = new Date();
  const job = await db.automationJob.findFirst({
    where: { status: { in: ["queued", "waiting"] }, nextRunAt: { lte: now } },
    orderBy: [{ nextRunAt: "asc" }, { createdAt: "asc" }],
  });
  if (!job) return null;
  const got = await db.automationJob.updateMany({
    where: { id: job.id, status: { in: ["queued", "waiting"] }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
    data: { status: "running", lockedUntil: new Date(Date.now() + LOCK_MS), attempts: { increment: 1 }, startedAt: job.startedAt || now },
  });
  return got.count ? db.automationJob.findUnique({ where: { id: job.id } }) : null;
}

const HANDLERS = {
  async daily(job, ctx) {
    const s = await getSettings();
    if (!job.progress?.discovered) {
      await ctx.save({ step: "discover" });
      const today = await db.seoTopic.count({ where: { discoveredAt: { gte: new Date(Date.now() - 20 * 3600e3) } } });
      if (today < 5) await discoverTopics({ log: ctx.log });
      await ctx.save({ progress: { ...job.progress, discovered: true } });
    }
    await ctx.save({ step: "select" });
    const allowedCats = s.categories?.length ? (await db.insightCategory.findMany({ where: { slug: { in: s.categories }, enabled: true } })).map((c) => c.id) : (await db.insightCategory.findMany({ where: { enabled: true } })).map((c) => c.id);
    const languages = Object.entries(s.languages).filter(([, on]) => on).map(([l]) => l);
    const candidates = await db.seoTopic.findMany({
      where: { status: "DISCOVERED", score: { gte: s.minTopicScore }, categoryId: { in: allowedCats }, language: { in: languages }, discoveredAt: { gte: new Date(Date.now() - 21 * 864e5) } },
      orderBy: { score: "desc" }, take: 30,
    });
    const recent = await db.insightArticle.findMany({ where: { createdAt: { gte: new Date(Date.now() - 120 * 864e5) } }, select: { title: true, primaryKeyword: true } });
    const picked = [];
    for (const t of candidates) {
      if (picked.length >= s.dailyLimit) break;
      const overlap = [...recent, ...picked].some((a) => similarity(a.title, t.title) >= 0.5 || similarity(a.primaryKeyword, t.primaryKeyword) >= 0.7);
      if (overlap) { await db.seoTopic.update({ where: { id: t.id }, data: { status: "REJECTED", rejectionReason: "Overlaps with a recent article" } }); continue; }
      picked.push(t);
    }
    for (const t of picked) {
      await db.seoTopic.update({ where: { id: t.id }, data: { status: "SELECTED" } });
      await enqueue("generate", `generate:${t.id}`, { topicId: t.id, daily: job.runKey });
    }
    await ctx.log("info", picked.length ? `Selected ${picked.length} topic(s): ${picked.map((t) => `"${t.title}" (${t.score})`).join(", ")}` : `No topic scored ${s.minTopicScore}+ today — nothing generated (quality over quantity).`);
    return { selected: picked.map((t) => t.id) };
  },
  async discover(job, ctx) {
    const topics = await discoverTopics({ log: ctx.log });
    return { discovered: topics.length };
  },
  generate: runGenerate,
  translate: runTranslate,
  refresh_scan: async (job, ctx) => scanForRefresh({ log: ctx.log }),
  refresh_draft: async (job, ctx) => draftRefresh(job.payload.revisionId, { log: ctx.log }),
  gsc_sync: async (job, ctx) => syncSearchConsole({ log: ctx.log }),
};

async function runJob(job) {
  const ctx = {
    log: (level, message, data) => log(job.id, level, message, data),
    save: async (data) => {
      Object.assign(job, data);
      await db.automationJob.update({ where: { id: job.id }, data: { ...data, lockedUntil: new Date(Date.now() + LOCK_MS) } });
    },
  };
  await ctx.log("info", `Started ${job.type}${job.attempts > 1 ? ` (attempt ${job.attempts})` : ""}`);
  try {
    const result = await HANDLERS[job.type](job, ctx);
    await db.automationJob.update({ where: { id: job.id }, data: { status: "succeeded", result: result ?? undefined, error: null, finishedAt: new Date(), lockedUntil: null, step: "done" } });
    await ctx.log("info", `Finished ${job.type}`);
  } catch (e) {
    const gem = e instanceof GeminiError;
    const permanent = e.permanent || (gem && (e.kind === "config" || e.kind === "blocked"));
    let delay = null;
    if (gem && e.kind === "quota_daily") delay = e.retryAfterMs;
    else if (!permanent && job.attempts < job.maxAttempts) delay = gem && e.retryAfterMs ? e.retryAfterMs : Math.min(60 * 60e3, 2 ** job.attempts * 60e3);
    if (delay != null) {
      await db.automationJob.update({ where: { id: job.id }, data: { status: "waiting", error: e.message, nextRunAt: new Date(Date.now() + delay), lockedUntil: null } });
      await ctx.log("warn", `${e.message} — will retry in ${Math.round(delay / 60000)} min`);
    } else {
      await db.automationJob.update({ where: { id: job.id }, data: { status: "failed", error: e.message, finishedAt: new Date(), lockedUntil: null } });
      await ctx.log("error", `Failed: ${e.message}`);
      if (job.type === "generate" && job.payload?.topicId) await db.seoTopic.update({ where: { id: job.payload.topicId }, data: { status: "DISCOVERED" } }).catch(() => {});
      await notify(`❌ ${job.type} failed: ${e.message}`);
    }
  }
}

let ticking = false;
/** One scheduler pass. Safe to call often and concurrently (one runs, the rest return). */
export async function tick({ budgetMs = 20 * 60 * 1000 } = {}) {
  if (ticking) return { skipped: "already running" };
  ticking = true;
  const started = Date.now();
  const ran = [];
  try {
    await ensureSeeded();
    await db.automationJob.updateMany({ where: { status: "running", lockedUntil: { lt: new Date() } }, data: { status: "waiting", nextRunAt: new Date() } });
    await scheduleDueJobs();
    const published = await publishDue();
    while (Date.now() - started < budgetMs) {
      const job = await claim();
      if (!job) break;
      await runJob(job);
      ran.push(`${job.type}:${job.id}`);
    }
    return { ran, published };
  } finally {
    ticking = false;
  }
}

/** Queue a job from the dashboard and start working on it straight away. */
export async function queueNow(type, payload, user) {
  const job = await enqueue(type, `${type}:${payload?.topicId || payload?.articleId || payload?.revisionId || "manual"}:${Date.now()}`, { ...payload, requestedBy: user?.name }, user?.name || null);
  void tick().catch((e) => console.error("[seo] tick failed:", e));
  return job;
}

/** Start a scheduler pass in the background (e.g. after a retry). */
export function kick() {
  void tick().catch((e) => console.error("[seo] tick failed:", e));
}
