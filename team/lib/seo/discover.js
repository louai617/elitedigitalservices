import "server-only";
import { db } from "../db";
import { generate } from "./gemini";
import { fetchAllSources } from "./sources";
import { fence, UNTRUSTED_RULE } from "./sanitize";
import { fingerprint, similarity } from "./text";
import { getServices } from "./site";
import { scoreTopic } from "./score";
import { keywordMetrics } from "./ads";
import { keywordStats } from "./gsc";
import { getSettings } from "./settings";

/**
 * Daily discovery:
 *   1. pull real items from every enabled source (trends, news, feeds, Reddit)
 *   2. Gemini groups them into candidate article topics, each tied to the
 *      source items that back it (by number — it cannot invent a source)
 *   3. drop duplicates of earlier topics and existing articles
 *   4. enrich with Keyword Planner / Search Console numbers where connected
 *   5. score
 */
const TOPICS_SCHEMA = {
  type: "OBJECT",
  properties: {
    topics: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING", description: "Working title of a useful article" },
          primaryKeyword: { type: "STRING", description: "The phrase a real person would type into Google, 2-6 words" },
          secondaryKeywords: { type: "ARRAY", items: { type: "STRING" } },
          questions: { type: "ARRAY", items: { type: "STRING" }, description: "Questions people ask about this, grounded in the sources" },
          searchIntent: { type: "STRING", enum: ["informational", "commercial", "transactional", "navigational"] },
          audience: { type: "STRING" },
          language: { type: "STRING", enum: ["en", "ar"] },
          location: { type: "STRING", description: "ISO country code the topic targets, e.g. QA, AE, SA; GLOBAL if not location-specific" },
          category: { type: "STRING" },
          relevance: { type: "INTEGER", description: "0-100: how directly an EMS service helps a reader acting on this" },
          businessPotential: { type: "INTEGER", description: "0-100: how likely a reader becomes an EMS enquiry" },
          evidence: { type: "ARRAY", items: { type: "INTEGER" }, description: "ids of the sources this topic is based on" },
          reasoning: { type: "STRING" },
        },
        required: ["title", "primaryKeyword", "secondaryKeywords", "questions", "searchIntent", "audience", "language", "location", "category", "relevance", "businessPotential", "evidence", "reasoning"],
      },
    },
  },
  required: ["topics"],
};

export async function discoverTopics({ log = async () => {} } = {}) {
  const settings = await getSettings();
  const categories = await db.insightCategory.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" } });
  const allowed = settings.categories?.length ? categories.filter((c) => settings.categories.includes(c.slug)) : categories;
  if (!allowed.length) throw new Error("No enabled categories. Enable at least one in SEO → Settings.");

  const items = await fetchAllSources(log);
  await log("info", `Fetched ${items.length} items from research sources`);
  if (!items.length) throw new Error("No research sources returned anything (see Settings → Research sources for errors).");

  // Newest and most-engaged first; cap what goes into one prompt.
  const pool = items
    .sort((a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0))
    .slice(0, 140);

  const services = await getServices();
  const existing = await db.seoTopic.findMany({ where: { discoveredAt: { gte: new Date(Date.now() - 120 * 864e5) } }, select: { title: true, primaryKeyword: true, fingerprint: true } });
  const articles = await db.insightArticle.findMany({ where: { status: { notIn: ["REJECTED"] } }, select: { title: true, primaryKeyword: true } });
  const languages = Object.entries(settings.languages).filter(([, on]) => on).map(([l]) => l);
  const want = Math.min(Math.max(settings.topicsPerDay, 10), 50);

  const prompt = `You are the research lead for Elite Media Solutions (EMS), a digital agency in Doha, Qatar. EMS services:
${services.map((s) => `- ${s.title}: ${s.summary}`).join("\n")}

Content categories (use the slug in "category"):
${allowed.map((c) => `- ${c.slug}: ${c.name} — ${c.themes.join("; ")}`).join("\n")}

Below are ${pool.length} items retrieved today from Google Trends, Google News, industry publications and online communities.
${UNTRUSTED_RULE}

${fence(pool)}

Task: propose up to ${want} article topics that EMS's audience (business owners and managers in Qatar and the GCC) would search for, based ONLY on what these sources show is happening now.
- Each topic must cite the ids of the source items it is based on in "evidence". Never cite an id that does not exist.
- Prefer specific, practical search intents over broad head terms. Skip celebrity, sports, politics and anything EMS cannot credibly help with.
- "relevance" and "businessPotential" must be honest; most topics are not a perfect fit.
- "language": ${languages.join(" or ")}. Only propose Arabic topics if "ar" is listed.
- Do NOT propose topics that repeat these existing ones:
${[...articles.map((a) => a.title), ...existing.slice(0, 80).map((t) => t.title)].map((t) => `  • ${t}`).join("\n") || "  (none)"}`;

  const { json } = await generate({ prompt, schema: TOPICS_SCHEMA, temperature: 0.4 });
  const proposals = Array.isArray(json?.topics) ? json.topics : [];
  await log("info", `Gemini proposed ${proposals.length} topics`);

  const created = [];
  const seenFp = [];
  for (const p of proposals) {
    const cat = allowed.find((c) => c.slug === p.category);
    const evidence = [...new Set((p.evidence || []).filter((n) => Number.isInteger(n) && n >= 1 && n <= pool.length))].map((n) => pool[n - 1]);
    if (!cat || !evidence.length || !p.primaryKeyword?.trim() || !languages.includes(p.language)) continue;
    const fp = fingerprint(p.title);
    const dup =
      existing.some((t) => t.fingerprint === fp || similarity(t.title, p.title) >= 0.6 || t.primaryKeyword.toLowerCase() === p.primaryKeyword.toLowerCase()) ||
      articles.some((a) => similarity(a.title, p.title) >= 0.55 || a.primaryKeyword.toLowerCase() === p.primaryKeyword.toLowerCase()) ||
      seenFp.some((f) => similarity(f, fp) >= 0.7);
    if (dup) continue;
    seenFp.push(fp);
    const trendItem = evidence.find((e) => e.kind === "google_trends");
    created.push({
      title: p.title.trim().slice(0, 200),
      fingerprint: fp,
      primaryKeyword: p.primaryKeyword.trim().toLowerCase().slice(0, 120),
      secondaryKeywords: (p.secondaryKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 8),
      questions: (p.questions || []).map((q) => q.trim()).filter(Boolean).slice(0, 8),
      searchIntent: p.searchIntent,
      audience: p.audience?.slice(0, 200) || null,
      language: p.language,
      location: /^[A-Z]{2}$/.test(p.location) ? p.location : "GLOBAL",
      categoryId: cat.id,
      relevanceScore: clamp(p.relevance),
      opportunityScore: clamp(p.businessPotential),
      trend: { mentions: evidence.length, ...(trendItem && { approxTraffic: trendItem.approxTraffic, geo: trendItem.geo }), reasoning: p.reasoning?.slice(0, 400) },
      sources: evidence.map((e) => ({ kind: e.kind, title: e.title, url: e.url, publisher: e.publisher, publishedAt: e.publishedAt, snippet: e.snippet?.slice(0, 500) })),
      discoverySource: trendItem ? "google_trends" : evidence[0].kind,
    });
  }

  // Real numbers where we have them.
  const settingsCountry = settings.primaryCountry || "QA";
  let volumes = new Map();
  try {
    volumes = await keywordMetrics(created.map((t) => t.primaryKeyword), { location: settingsCountry, language: "en" });
    if (volumes.size) await log("info", `Keyword Planner: metrics for ${volumes.size} keywords`);
  } catch (e) {
    await log("warn", `Keyword Planner unavailable: ${e.message}`);
  }

  const saved = [];
  for (const t of created) {
    const m = volumes.get(t.primaryKeyword);
    if (m) Object.assign(t, { searchVolume: m.avgMonthlySearches, competition: m.competition, competitionIndex: m.competitionIndex });
    const gsc = await keywordStats(t.primaryKeyword).catch(() => null);
    const { score, breakdown } = scoreTopic(t, settings.weights, gsc);
    saved.push(await db.seoTopic.create({ data: { ...t, score, scoreBreakdown: breakdown } }));
  }
  await log("info", `Saved ${saved.length} new topics (${proposals.length - saved.length} skipped as duplicates or invalid)`);
  return saved;
}

const clamp = (n) => (Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null);

/** Re-score every open topic, e.g. after the weights change. */
export async function rescoreTopics() {
  const settings = await getSettings();
  const topics = await db.seoTopic.findMany({ where: { status: { in: ["DISCOVERED", "SELECTED"] } } });
  for (const t of topics) {
    const gsc = await keywordStats(t.primaryKeyword).catch(() => null);
    const { score, breakdown } = scoreTopic(t, settings.weights, gsc);
    await db.seoTopic.update({ where: { id: t.id }, data: { score, scoreBreakdown: breakdown } });
  }
  return topics.length;
}

/** Add a Search Console query (or a manual idea) as a topic. */
export async function addTopicManually({ title, primaryKeyword, categoryId, language = "en", source = "manual", impressions = null }) {
  const settings = await getSettings();
  const t = {
    title, fingerprint: fingerprint(title), primaryKeyword: primaryKeyword.toLowerCase(), secondaryKeywords: [], questions: [],
    language, location: settings.primaryCountry || "QA", categoryId: categoryId || null, sources: [], discoverySource: source,
    trend: impressions ? { searchConsoleImpressions: impressions } : null,
  };
  const gsc = await keywordStats(t.primaryKeyword).catch(() => null);
  const { score, breakdown } = scoreTopic(t, settings.weights, gsc);
  return db.seoTopic.create({ data: { ...t, score, scoreBreakdown: breakdown } });
}
