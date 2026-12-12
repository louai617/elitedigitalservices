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
import { DEFAULT_CALENDAR, DEFAULT_INDUSTRIES, FORMATS, upcomingEvents } from "./playbook";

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

async function discoverFromNews({ log = async () => {}, want: wantOverride = null } = {}) {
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
  const want = wantOverride ?? Math.min(Math.max(settings.topicsPerDay, 10), 50);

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

  return enrichAndSave(created, { settings, log, proposed: proposals.length });
}


/** Add Keyword Planner / Search Console numbers where connected, score, save. */
async function enrichAndSave(created, { settings, log, proposed }) {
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
  await log("info", `Saved ${saved.length} new topics (${proposed - saved.length} skipped as duplicates or invalid)`);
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

// ---------------------------------------------------------------------------
// Search-led discovery: what business owners in Qatar actually type into Google.
// ---------------------------------------------------------------------------
const SEARCH_SCHEMA = {
  type: "OBJECT",
  properties: {
    topics: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          searchPhrase: { type: "STRING", description: "Exactly what a person types into Google, lowercase, 3-8 words" },
          title: { type: "STRING", description: "Article title that leads with the search phrase" },
          format: { type: "STRING", enum: FORMATS.map((f) => f.id) },
          secondaryKeywords: { type: "ARRAY", items: { type: "STRING" } },
          questions: { type: "ARRAY", items: { type: "STRING" } },
          searchIntent: { type: "STRING", enum: ["informational", "commercial", "transactional", "navigational"] },
          audience: { type: "STRING" },
          language: { type: "STRING", enum: ["en", "ar"] },
          location: { type: "STRING" },
          category: { type: "STRING" },
          season: { type: "STRING", description: "Name of the calendar event this targets, or empty" },
          relevance: { type: "INTEGER" },
          businessPotential: { type: "INTEGER" },
          whySearched: { type: "STRING", description: "Who searches this and what decision they are about to make" },
        },
        required: ["searchPhrase", "title", "format", "secondaryKeywords", "questions", "searchIntent", "audience", "language", "location", "category", "season", "relevance", "businessPotential", "whySearched"],
      },
    },
  },
  required: ["topics"],
};

async function discoverSearchLed({ log = async () => {}, want = 20 } = {}) {
  const settings = await getSettings();
  const categories = await db.insightCategory.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" } });
  const allowed = settings.categories?.length ? categories.filter((c) => settings.categories.includes(c.slug)) : categories;
  if (!allowed.length) throw new Error("No enabled categories. Enable at least one in SEO → Settings.");
  const services = await getServices();
  const languages = Object.entries(settings.languages).filter(([, on]) => on).map(([l]) => l);
  const industries = (settings.industries?.length ? settings.industries : DEFAULT_INDUSTRIES);
  const events = upcomingEvents(settings.calendar || DEFAULT_CALENDAR);
  const year = new Date().getFullYear();
  const existing = await db.seoTopic.findMany({ where: { discoveredAt: { gte: new Date(Date.now() - 180 * 864e5) } }, select: { title: true, primaryKeyword: true, fingerprint: true } });
  const articles = await db.insightArticle.findMany({ where: { status: { notIn: ["REJECTED"] } }, select: { title: true, primaryKeyword: true } });
  // Real queries people already find EMS with — the best hint of what to write next.
  const gscQueries = await db.searchMetric.groupBy({ by: ["query"], where: { dimension: "page_query", date: { gte: new Date(Date.now() - 60 * 864e5) } }, _sum: { impressions: true }, orderBy: { _sum: { impressions: "desc" } }, take: 40 }).catch(() => []);

  const prompt = `You plan the blog of Elite Media Solutions (EMS), a digital agency in Doha, Qatar. EMS services:
${services.map((s) => `- ${s.title}: ${s.summary}`).join("\n")}
- Video production (incl. medical/clinic videos) and photography

Goal: articles that rank on Google for searches business owners and managers in Qatar (and the GCC) actually make when they are about to buy or decide — then convert them into EMS enquiries. Write like a sharp local agency, not a tech news site.

Proven formats (use the id in "format"):
${FORMATS.map((f) => `- ${f.id}: ${f.label} — e.g. "${f.example}"`).join("\n")}

Industries in Qatar worth targeting: ${industries.join(", ")}.
${events.length ? `Upcoming calendar moments (publish ahead of them):\n${events.map((e) => `- ${e.name} on ${e.date} (in ${e.inDays} days)${e.note ? ` — ${e.note}` : ""}`).join("\n")}` : "No calendar moments in the next 10 weeks."}
${gscQueries.length ? `Real Google searches EMS already appears for (Search Console):\n${gscQueries.map((q) => `- ${q.query} (${q._sum.impressions} impressions)`).join("\n")}` : ""}

Content categories (use the slug in "category"):
${allowed.map((c) => `- ${c.slug}: ${c.name}`).join("\n")}

Propose ${want} topics:
- "searchPhrase" must be the literal query people type (e.g. "website design cost qatar", "best pos system for restaurants qatar", "how to rank on google maps doha"), not a headline.
- Mix: about a third cost guides / comparisons / how-to-choose for EMS services; a third industry playbooks (EMS service × one industry); the rest problems, how-tos, local practical guides${events.length ? " and seasonal pieces for the upcoming moments" : ""}.
- Titles lead with the search phrase, are specific and confident, and use "(${year} Guide)" or the year only where freshness matters. No vague titles like "a practical guide for businesses".
- Location: "QA" unless the topic is clearly GCC-wide ("GCC") or Saudi ("SA").
- language: ${languages.join(" or ")}${languages.includes("ar") ? ' — Arabic topics must use phrases Gulf users really search in Arabic' : ""}.
- Do not propose "top N companies" lists, and nothing that repeats these:
${[...articles.map((a) => a.title), ...existing.slice(0, 100).map((t) => t.title)].map((t) => `  • ${t}`).join("\n") || "  (none)"}`;

  const { json } = await generate({ prompt, schema: SEARCH_SCHEMA, temperature: 0.6 });
  const proposals = Array.isArray(json?.topics) ? json.topics : [];
  await log("info", `Search playbook: Gemini proposed ${proposals.length} search-led topics`);

  const created = [], seen = [];
  for (const p of proposals) {
    const cat = allowed.find((c) => c.slug === p.category);
    const kw = String(p.searchPhrase || "").trim().toLowerCase();
    if (!cat || !kw || !languages.includes(p.language) || !FORMATS.some((f) => f.id === p.format)) continue;
    const fp = fingerprint(p.title);
    const dup =
      existing.some((t) => t.fingerprint === fp || similarity(t.title, p.title) >= 0.6 || t.primaryKeyword.toLowerCase() === kw) ||
      articles.some((a) => similarity(a.title, p.title) >= 0.55 || a.primaryKeyword.toLowerCase() === kw) ||
      seen.some((f) => similarity(f, fp) >= 0.7);
    if (dup) continue;
    seen.push(fp);
    const event = p.season ? events.find((e) => e.name.toLowerCase() === p.season.toLowerCase() || p.season.toLowerCase().includes(e.name.toLowerCase().split(" (")[0])) : null;
    created.push({
      title: p.title.trim().slice(0, 200), fingerprint: fp, primaryKeyword: kw.slice(0, 120),
      secondaryKeywords: (p.secondaryKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 8),
      questions: (p.questions || []).map((q) => q.trim()).filter(Boolean).slice(0, 8),
      searchIntent: p.searchIntent, audience: p.audience?.slice(0, 200) || null, language: p.language,
      location: /^[A-Z]{2}$/.test(p.location) ? p.location : "GLOBAL", categoryId: cat.id,
      relevanceScore: clamp(p.relevance), opportunityScore: clamp(p.businessPotential),
      trend: { format: p.format, reasoning: p.whySearched?.slice(0, 400), ...(event && { season: { event: event.name, date: event.date, inDays: event.inDays } }) },
      sources: [], discoverySource: event ? "seasonal" : "search_playbook",
    });
  }
  return enrichAndSave(created, { settings, log, proposed: proposals.length });
}

/**
 * Daily discovery: search-led topics (playbook, Search Console, calendar) plus
 * news/trend topics, in the proportion set in Settings.
 */
export async function discoverTopics({ log = async () => {} } = {}) {
  const settings = await getSettings();
  const total = Math.min(Math.max(settings.topicsPerDay, 10), 50);
  const searchWant = Math.round((total * (settings.searchLedShare ?? 70)) / 100);
  const newsWant = total - searchWant;
  const saved = [];
  const errors = [];
  if (searchWant > 0) {
    try { saved.push(...(await discoverSearchLed({ log, want: searchWant }))); } catch (e) { errors.push(e); await log("warn", `Search playbook: ${e.message}`); }
  }
  if (newsWant > 0) {
    try { saved.push(...(await discoverFromNews({ log, want: newsWant }))); } catch (e) { errors.push(e); await log("warn", `News discovery: ${e.message}`); }
  }
  if (!saved.length && errors.length) throw errors[0];
  return saved;
}
