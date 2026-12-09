import "server-only";
import { db } from "../db";
import { accessToken, googleStatus } from "./google";
import { getSecret } from "./settings";

/**
 * Google Ads Keyword Planner — real monthly search volumes and competition.
 * Needs: Google connected WITH the Ads scope, an approved developer token,
 * and the Ads customer ID (and manager ID if accessed through one).
 */
const GEO = { QA: 2634, AE: 2784, SA: 2682, KW: 2414, BH: 2048, OM: 2512, US: 2840, GB: 2826 };
const LANG = { en: 1000, ar: 1019 };
const API = () => process.env.GOOGLE_ADS_API_BASE || "https://googleads.googleapis.com";
const VERSION = () => process.env.GOOGLE_ADS_API_VERSION || "v21";

export async function adsStatus() {
  const [g, cfg] = await Promise.all([googleStatus(), getSecret("google_ads")]);
  const ready = g.connected && g.hasAdsScope && !!cfg?.developerToken && !!cfg?.customerId;
  return {
    ready,
    developerToken: !!cfg?.developerToken,
    customerId: cfg?.customerId || null,
    loginCustomerId: cfg?.loginCustomerId || null,
    missing: [
      !g.connected && "Connect Google",
      g.connected && !g.hasAdsScope && "Reconnect Google with Keyword Planner access",
      !cfg?.developerToken && "Google Ads developer token",
      !cfg?.customerId && "Google Ads customer ID",
    ].filter(Boolean),
  };
}

/** Historical metrics for exact keywords; stores and returns them by term. */
export async function keywordMetrics(keywords, { location = "QA", language = "en" } = {}) {
  const status = await adsStatus();
  if (!status.ready) return new Map();
  const cfg = await getSecret("google_ads");
  const cid = String(cfg.customerId).replace(/\D/g, "");
  const terms = [...new Set(keywords.map((k) => k.toLowerCase().trim()).filter(Boolean))].slice(0, 100);
  if (!terms.length) return new Map();
  const res = await fetch(`${API()}/${VERSION()}/customers/${cid}:generateKeywordHistoricalMetrics`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      "developer-token": cfg.developerToken,
      ...(cfg.loginCustomerId && { "login-customer-id": String(cfg.loginCustomerId).replace(/\D/g, "") }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      keywords: terms,
      geoTargetConstants: [`geoTargetConstants/${GEO[location] || GEO.QA}`],
      language: `languageConstants/${LANG[language] || LANG.en}`,
      keywordPlanNetwork: "GOOGLE_SEARCH",
    }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Keyword Planner: ${data.error?.message || res.status}`);
  const out = new Map();
  for (const r of data.results || []) {
    const m = r.keywordMetrics || {};
    const row = {
      avgMonthlySearches: m.avgMonthlySearches != null ? Number(m.avgMonthlySearches) : null,
      competition: m.competition || null,
      competitionIndex: m.competitionIndex != null ? Number(m.competitionIndex) : null,
      lowBid: m.lowTopOfPageBidMicros ? Number(m.lowTopOfPageBidMicros) / 1e6 : null,
      highBid: m.highTopOfPageBidMicros ? Number(m.highTopOfPageBidMicros) / 1e6 : null,
    };
    const term = String(r.text).toLowerCase();
    out.set(term, row);
    await db.seoKeyword.upsert({
      where: { term_language_location: { term, language, location } },
      create: { term, language, location, source: "google_ads", ...row },
      update: { ...row, fetchedAt: new Date() },
    });
  }
  return out;
}
