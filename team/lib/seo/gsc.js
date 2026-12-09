import "server-only";
import { db } from "../db";
import { accessToken } from "./google";
import { getSettings } from "./settings";
import { expectedCtr } from "./score";
import { similarity } from "./text";

/**
 * Google Search Console: what people actually searched to find the site.
 * Note what it is NOT: it reports our own impressions, clicks, CTR and
 * average position — not search volume, and not guaranteed rankings.
 */
const API = () => process.env.GSC_API_BASE || "https://www.googleapis.com";

async function gsc(path, body) {
  const token = await accessToken();
  const res = await fetch(`${API()}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, ...(body && { "Content-Type": "application/json" }) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Search Console: ${data.error?.message || res.status}`);
  return data;
}

export async function listSites() {
  const data = await gsc("/webmasters/v3/sites");
  return (data.siteEntry || []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl);
}

const day = (d) => d.toISOString().slice(0, 10);

async function queryAll(siteUrl, dimensions, startDate, endDate) {
  const rows = [];
  for (let startRow = 0; startRow < 100000; startRow += 25000) {
    const data = await gsc(`/webmasters/v3/sites/${encodeURIComponent(siteUrl)}/searchAnalytics/query`, {
      startDate, endDate, dimensions, rowLimit: 25000, startRow, dataState: "final",
    });
    rows.push(...(data.rows || []));
    if (!data.rows || data.rows.length < 25000) break;
  }
  return rows;
}

/** Pull the last `days` of data into SearchMetric (replacing that window). */
export async function syncSearchConsole({ days = 35, log = async () => {} } = {}) {
  const settings = await getSettings();
  const siteUrl = settings.gscSiteUrl;
  if (!siteUrl) throw new Error("Choose the Search Console property in SEO → Settings.");
  const end = new Date(Date.now() - 2 * 864e5); // data lags ~2 days
  const start = new Date(end.getTime() - days * 864e5);
  const sets = [
    ["page_query", ["date", "page", "query"]],
    ["page", ["date", "page"]],
    ["country", ["date", "country"]],
    ["device", ["date", "device"]],
  ];
  let total = 0;
  for (const [dimension, dims] of sets) {
    const rows = await queryAll(siteUrl, dims, day(start), day(end));
    const data = rows.map((r) => {
      const k = Object.fromEntries(dims.map((d, i) => [d, r.keys[i]]));
      return {
        date: new Date(`${k.date}T00:00:00Z`), dimension,
        page: k.page || "", query: (k.query || "").slice(0, 500), country: k.country || "", device: k.device || "",
        clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position,
      };
    });
    await db.$transaction([
      db.searchMetric.deleteMany({ where: { dimension, date: { gte: new Date(`${day(start)}T00:00:00Z`), lte: new Date(`${day(end)}T00:00:00Z`) } } }),
      db.searchMetric.createMany({ data, skipDuplicates: true }),
    ]);
    total += data.length;
    await log("info", `Search Console: ${data.length} ${dimension} rows`);
  }
  return { rows: total, from: day(start), to: day(end) };
}

export async function hasSearchData() {
  return (await db.searchMetric.count({ take: 1 })) > 0;
}

const since = (days) => new Date(Date.now() - days * 864e5);

/** Totals and breakdowns for the dashboard (last `days`). */
export async function searchSummary(days = 28) {
  const where = { dimension: "page", date: { gte: since(days + 2) } };
  const [tot, series, topPages, topQueries, countries, devices] = await Promise.all([
    db.searchMetric.aggregate({ where, _sum: { clicks: true, impressions: true } }),
    db.searchMetric.groupBy({ by: ["date"], where, _sum: { clicks: true, impressions: true }, orderBy: { date: "asc" } }),
    db.searchMetric.groupBy({ by: ["page"], where, _sum: { clicks: true, impressions: true }, orderBy: { _sum: { clicks: "desc" } }, take: 15 }),
    db.searchMetric.groupBy({ by: ["query"], where: { dimension: "page_query", date: { gte: since(days + 2) } }, _sum: { clicks: true, impressions: true }, _avg: { position: true }, orderBy: { _sum: { clicks: "desc" } }, take: 20 }),
    db.searchMetric.groupBy({ by: ["country"], where: { dimension: "country", date: { gte: since(days + 2) } }, _sum: { clicks: true, impressions: true }, orderBy: { _sum: { clicks: "desc" } }, take: 10 }),
    db.searchMetric.groupBy({ by: ["device"], where: { dimension: "device", date: { gte: since(days + 2) } }, _sum: { clicks: true, impressions: true }, orderBy: { _sum: { clicks: "desc" } } }),
  ]);
  // Average position and CTR weighted by impressions (Search Console's own method).
  const pos = await db.searchMetric.findMany({ where, select: { impressions: true, position: true } });
  const imp = pos.reduce((s, r) => s + r.impressions, 0);
  const clicks = tot._sum.clicks || 0, impressions = tot._sum.impressions || 0;
  return {
    clicks, impressions,
    ctr: impressions ? clicks / impressions : 0,
    position: imp ? pos.reduce((s, r) => s + r.position * r.impressions, 0) / imp : null,
    series: series.map((s) => ({ date: s.date.toISOString().slice(0, 10), clicks: s._sum.clicks, impressions: s._sum.impressions })),
    topPages: topPages.map((p) => ({ page: p.page, clicks: p._sum.clicks, impressions: p._sum.impressions })),
    topQueries: topQueries.map((q) => ({ query: q.query, clicks: q._sum.clicks, impressions: q._sum.impressions, position: q._avg.position })),
    countries: countries.map((c) => ({ country: c.country, clicks: c._sum.clicks, impressions: c._sum.impressions })),
    devices: devices.map((d) => ({ device: d.device, clicks: d._sum.clicks, impressions: d._sum.impressions })),
  };
}

/** Per-article performance, by URL path. */
export async function articleMetrics(days = 28) {
  const rows = await db.searchMetric.findMany({ where: { dimension: "page", date: { gte: since(days + 2) } }, select: { page: true, clicks: true, impressions: true, position: true } });
  const by = new Map();
  for (const r of rows) {
    let path;
    try { path = new URL(r.page).pathname; } catch { continue; }
    const m = by.get(path) || { clicks: 0, impressions: 0, posSum: 0 };
    m.clicks += r.clicks; m.impressions += r.impressions; m.posSum += r.position * r.impressions;
    by.set(path, m);
  }
  return new Map([...by].map(([p, m]) => [p, { clicks: m.clicks, impressions: m.impressions, ctr: m.impressions ? m.clicks / m.impressions : 0, position: m.impressions ? m.posSum / m.impressions : null }]));
}

/** Search Console data for a keyword (exact query match), last 28 days. */
export async function keywordStats(keyword) {
  const rows = await db.searchMetric.findMany({ where: { dimension: "page_query", query: keyword.toLowerCase(), date: { gte: since(30) } }, select: { impressions: true, position: true } });
  if (!rows.length) return null;
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  return { impressions, position: impressions ? rows.reduce((s, r) => s + r.position * r.impressions, 0) / impressions : null };
}

/**
 * Opportunities from real search data:
 *   lowCtr      — impressions but fewer clicks than the position should earn
 *   nearPage1   — queries averaging position 8–20
 *   declining   — pages whose clicks fell ≥30% vs the previous 2 weeks
 *   gaps        — queries we get impressions for but have no article about
 */
export async function opportunities() {
  const q = await db.searchMetric.groupBy({ by: ["query", "page"], where: { dimension: "page_query", date: { gte: since(30) } }, _sum: { clicks: true, impressions: true }, _avg: { position: true } });
  const queries = q.map((r) => ({ query: r.query, page: r.page, clicks: r._sum.clicks, impressions: r._sum.impressions, position: r._avg.position, ctr: r._sum.impressions ? r._sum.clicks / r._sum.impressions : 0 }));

  const lowCtr = queries.filter((r) => r.impressions >= 100 && r.ctr < expectedCtr(r.position) * 0.5).sort((a, b) => b.impressions - a.impressions).slice(0, 20);
  const nearPage1 = queries.filter((r) => r.position >= 8 && r.position <= 20 && r.impressions >= 20).sort((a, b) => b.impressions - a.impressions).slice(0, 20);

  const pages = async (from, to) => {
    const g = await db.searchMetric.groupBy({ by: ["page"], where: { dimension: "page", date: { gte: since(from), lt: since(to) } }, _sum: { clicks: true } });
    return new Map(g.map((x) => [x.page, x._sum.clicks || 0]));
  };
  const [recent, prior] = await Promise.all([pages(16, 2), pages(30, 16)]);
  const declining = [...prior]
    .filter(([p, before]) => before >= 10 && (recent.get(p) || 0) <= before * 0.7)
    .map(([page, before]) => ({ page, before, after: recent.get(page) || 0, change: ((recent.get(page) || 0) - before) / before }))
    .sort((a, b) => a.change - b.change)
    .slice(0, 20);

  const articles = await db.insightArticle.findMany({ where: { status: { in: ["PUBLISHED", "AWAITING_APPROVAL", "SCHEDULED"] } }, select: { title: true, primaryKeyword: true } });
  const topics = await db.seoTopic.findMany({ where: { discoveredAt: { gte: since(90) } }, select: { primaryKeyword: true, title: true } });
  const covered = (query) =>
    articles.some((a) => similarity(query, a.primaryKeyword) >= 0.5 || similarity(query, a.title) >= 0.4) ||
    topics.some((t) => similarity(query, t.primaryKeyword) >= 0.6);
  const byQuery = new Map();
  for (const r of queries) {
    const m = byQuery.get(r.query) || { query: r.query, impressions: 0, clicks: 0, posSum: 0, pages: new Set() };
    m.impressions += r.impressions; m.clicks += r.clicks; m.posSum += r.position * r.impressions; m.pages.add(r.page);
    byQuery.set(r.query, m);
  }
  const gaps = [...byQuery.values()]
    .filter((m) => m.impressions >= 30 && ![...m.pages].some((p) => { try { return new URL(p).pathname.startsWith("/blog/"); } catch { return false; } }) && !covered(m.query))
    .map((m) => ({ query: m.query, impressions: m.impressions, clicks: m.clicks, position: m.impressions ? m.posSum / m.impressions : null }))
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 20);

  return { lowCtr, nearPage1, declining, gaps };
}
