import "server-only";
import { db } from "../db";
import { getSecret } from "./settings";
import { parseFeed } from "./rss";
import { safeUrl, stripHtml } from "./sanitize";

/**
 * Research sources. Each fetcher returns items:
 *   { title, url, snippet, publishedAt, publisher, kind, sourceName, approxTraffic? }
 * Only official feeds/APIs are used — no scraping of sites that forbid it.
 *   google_trends — Google Trends "trending now" RSS (public feed), by country
 *   google_news   — Google News RSS search (public feed), by query
 *   rss           — any publication's RSS/Atom feed
 *   reddit        — Reddit's official API (needs an app id/secret; off until set)
 */
const UA = "EMS-Insights-Research/1.0 (+https://elitemedia.qa)";

async function get(url, { headers = {}, timeout = 15000 } = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/xml, application/json;q=0.9, */*;q=0.5", ...headers }, signal: AbortSignal.timeout(timeout), cache: "no-store" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
}

const TRENDS = (geo) => `${process.env.TRENDS_RSS_BASE || "https://trends.google.com"}/trending/rss?geo=${encodeURIComponent(geo)}`;
const NEWS = (q, geo = "QA", lang = "en") =>
  `${process.env.NEWS_RSS_BASE || "https://news.google.com"}/rss/search?q=${encodeURIComponent(q + " when:7d")}&hl=${lang}&gl=${geo}&ceid=${geo}:${lang}`;

async function fetchTrends(geo) {
  const items = parseFeed(await (await get(TRENDS(geo))).text());
  return items.map((i) => ({
    title: i.title,
    url: i.news?.[0]?.url || null,
    snippet: (i.news || []).map((n) => `${n.title} (${n.publisher})`).join(" · ").slice(0, 900),
    publishedAt: i.publishedAt,
    publisher: "Google Trends",
    approxTraffic: i.approxTraffic,
    geo,
    related: i.news || [],
  }));
}

export async function fetchNews(query, geo = "QA", lang = "en") {
  const items = parseFeed(await (await get(NEWS(query, geo, lang))).text());
  return items.map((i) => {
    // Google News titles end with " - Publisher".
    const m = /^(.*)\s+-\s+([^-]+)$/.exec(i.title);
    return { ...i, title: m ? m[1] : i.title, publisher: i.publisher || (m ? m[2].trim() : null) };
  });
}

async function fetchRss(url) {
  return parseFeed(await (await get(url)).text());
}

let redditToken = { value: null, until: 0 };
async function fetchReddit(sub) {
  const creds = await getSecret("reddit");
  if (!creds?.clientId || !creds?.clientSecret) throw new Error("Reddit isn't connected (add an app id and secret in Settings).");
  if (!redditToken.value || Date.now() > redditToken.until) {
    const res = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString("base64")}`, "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token) throw new Error(`Reddit auth failed (${res.status})`);
    redditToken = { value: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
  }
  const res = await get(`https://oauth.reddit.com/r/${encodeURIComponent(sub)}/hot?limit=25&raw_json=1`, { headers: { Authorization: `Bearer ${redditToken.value}` } });
  const data = await res.json();
  return (data?.data?.children || [])
    .map((c) => c.data)
    .filter((p) => !p.stickied && !p.over_18 && p.score >= 5)
    .map((p) => ({
      title: stripHtml(p.title),
      url: safeUrl(`https://www.reddit.com${p.permalink}`),
      snippet: stripHtml(p.selftext || "").slice(0, 600),
      publishedAt: new Date(p.created_utc * 1000).toISOString(),
      publisher: `r/${sub}`,
      engagement: { score: p.score, comments: p.num_comments },
    }));
}

/** Fetch every enabled source, recording success/failure per source. */
export async function fetchAllSources(jobLog = () => {}) {
  const sources = await db.researchSource.findMany({ where: { enabled: true } });
  const items = [];
  for (const s of sources) {
    try {
      const got =
        s.kind === "google_trends" ? await fetchTrends(s.value)
        : s.kind === "google_news" ? await fetchNews(s.value)
        : s.kind === "rss" ? await fetchRss(s.value)
        : s.kind === "reddit" ? await fetchReddit(s.value)
        : [];
      const fresh = got.filter((i) => !i.publishedAt || Date.now() - new Date(i.publishedAt) < 14 * 864e5).slice(0, 30);
      items.push(...fresh.map((i) => ({ ...i, kind: s.kind, sourceName: s.name })));
      await db.researchSource.update({ where: { id: s.id }, data: { lastFetchedAt: new Date(), lastError: null, lastCount: fresh.length } });
    } catch (e) {
      await db.researchSource.update({ where: { id: s.id }, data: { lastFetchedAt: new Date(), lastError: String(e.message).slice(0, 300), lastCount: 0 } });
      await jobLog("warn", `Source "${s.name}" failed: ${e.message}`);
    }
  }
  // Same story from several feeds → keep one copy.
  const seen = new Set();
  return items.filter((i) => {
    const k = (i.url || i.title).toLowerCase().replace(/[?#].*$/, "");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Sources created on first run; editable in Settings → Research sources. */
export const DEFAULT_SOURCES = [
  { name: "Google Trends — Qatar", kind: "google_trends", value: "QA" },
  { name: "Google Trends — UAE", kind: "google_trends", value: "AE" },
  { name: "News: AI agents & automation", kind: "google_news", value: "AI agents business automation" },
  { name: "News: Qatar digital transformation", kind: "google_news", value: "Qatar digital transformation technology" },
  { name: "News: GCC startups & tech", kind: "google_news", value: "GCC startups technology investment" },
  { name: "News: SEO & Google Search updates", kind: "google_news", value: "Google search algorithm update SEO" },
  { name: "News: web development trends", kind: "google_news", value: "web development trends ecommerce" },
  { name: "News: digital marketing Middle East", kind: "google_news", value: "digital marketing Middle East" },
  { name: "Search Engine Land", kind: "rss", value: "https://searchengineland.com/feed" },
  { name: "Search Engine Journal", kind: "rss", value: "https://www.searchenginejournal.com/feed/" },
  { name: "TechCrunch — AI", kind: "rss", value: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { name: "Smashing Magazine", kind: "rss", value: "https://www.smashingmagazine.com/feed/" },
  { name: "Reddit r/SEO", kind: "reddit", value: "SEO", enabled: false },
  { name: "Reddit r/webdev", kind: "reddit", value: "webdev", enabled: false },
  { name: "Reddit r/artificial", kind: "reddit", value: "artificial", enabled: false },
  { name: "Reddit r/qatar", kind: "reddit", value: "qatar", enabled: false },
];
