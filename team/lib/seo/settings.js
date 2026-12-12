import "server-only";
import { db } from "../db";
import { decrypt, encrypt } from "./crypto";

/** Every knob the dashboard exposes, with safe defaults for the free Gemini tier. */
export const DEFAULT_SETTINGS = {
  mode: "approval", // automatic | approval | manual
  dailyLimit: 1,
  publishTime: "08:00",
  timezone: "Asia/Qatar",
  languages: { en: true, ar: false },
  autoTranslate: false, // write an Arabic version of each English article (always reviewed)
  countries: ["QA", "AE", "SA"],
  primaryCountry: "QA",
  categories: [], // empty = all enabled categories
  minSeoScore: 75,
  minQualityScore: 75,
  wordsMin: 1200,
  wordsMax: 1800,
  weights: { demand: 25, relevance: 25, intent: 20, momentum: 15, competition: 10, freshness: 5 },
  topicsPerDay: 40,
  // Share of each day's topics that come from the search-led playbook; the rest from news/trends.
  searchLedShare: 70,
  industries: null, // null = playbook defaults
  calendar: null,
  // Facts EMS provides about itself (prices, process, timelines). Trusted, may be quoted.
  companyFacts: "",
  minTopicScore: 45,
  gemini: {
    model: "gemini-3.5-flash-lite",
    fallbackModel: "",
    grounding: true, // research with Google Search grounding (real, cited sources)
    minIntervalMs: 7000, // ~8 requests/minute, under the free-tier limit
    dailyRequestLimit: 200,
    maxOutputTokens: 8192,
  },
  refresh: { staleMonths: 9, enabled: true },
  notifications: { telegram: true },
  gscSiteUrl: "", // e.g. sc-domain:elitemedia.qa or https://elitemedia.qa/
};

const merge = (base, over) => {
  if (!over || typeof over !== "object" || Array.isArray(over)) return over ?? base;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    out[k] = base && typeof base[k] === "object" && !Array.isArray(base[k]) ? merge(base[k], v) : v;
  }
  return out;
};

export async function getSettings() {
  const row = await db.seoSetting.findUnique({ where: { id: "singleton" } });
  return merge(DEFAULT_SETTINGS, row?.data || {});
}

export async function saveSettings(patch) {
  const next = merge(await getSettings(), patch);
  await db.seoSetting.upsert({ where: { id: "singleton" }, create: { id: "singleton", data: next }, update: { data: next } });
  return next;
}

// ---- secrets (API keys, OAuth tokens), encrypted at rest ------------------

export async function getSecret(provider) {
  const row = await db.integrationCredential.findUnique({ where: { provider } });
  return row ? { ...decrypt(row.encrypted), _account: row.account, _connectedAt: row.connectedAt, _scopes: row.scopes } : null;
}

export async function setSecret(provider, value, { account = null, scopes = [], meta = null } = {}) {
  const encrypted = encrypt(value);
  await db.integrationCredential.upsert({
    where: { provider },
    create: { provider, encrypted, account, scopes, meta },
    update: { encrypted, account, scopes, meta },
  });
}

export async function deleteSecret(provider) {
  await db.integrationCredential.deleteMany({ where: { provider } });
}

/** Gemini key: the dashboard's stored key, else GEMINI_API_KEY in .env. */
export async function geminiKey() {
  const s = await getSecret("gemini");
  return s?.apiKey || process.env.GEMINI_API_KEY || null;
}

/** Google OAuth client (for Search Console + Keyword Planner). */
export async function googleClient() {
  const s = await getSecret("google_client");
  return {
    clientId: s?.clientId || process.env.GOOGLE_CLIENT_ID || null,
    clientSecret: s?.clientSecret || process.env.GOOGLE_CLIENT_SECRET || null,
  };
}
