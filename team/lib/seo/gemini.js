import "server-only";
import { db } from "../db";
import { geminiKey, getSettings, saveSettings } from "./settings";

/**
 * Gemini client for the free tier: spaces requests out, counts daily usage,
 * retries temporary failures with exponential backoff, and tells quota
 * exhaustion apart from transient errors so jobs can wait instead of failing.
 */

const BASE = () => (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");

export class GeminiError extends Error {
  constructor(message, { kind = "error", retryAfterMs = null, status = null } = {}) {
    super(message);
    this.kind = kind; // quota_daily | rate_limited | transient | config | blocked | invalid | error
    this.retryAfterMs = retryAfterMs;
    this.status = status;
  }
}

// Google resets free-tier daily quotas at midnight Pacific time.
const quotaDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
export const msUntilQuotaReset = () => {
  const now = new Date();
  const pt = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
  const next = new Date(pt);
  next.setHours(24, 5, 0, 0);
  return next - pt;
};

async function bump(fields) {
  const day = quotaDay();
  await db.geminiUsage.upsert({
    where: { day },
    create: { day, requests: 0, inputTokens: 0, outputTokens: 0, errors: 0, rateLimited: 0, ...Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v])) },
    update: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { increment: v }])),
  }).catch(() => {});
}

export async function usageToday() {
  return (await db.geminiUsage.findUnique({ where: { day: quotaDay() } })) || { requests: 0, inputTokens: 0, outputTokens: 0, errors: 0, rateLimited: 0 };
}

let lastCallAt = 0;
let queue = Promise.resolve();
/** One request at a time, at least minIntervalMs apart (requests-per-minute limit). */
function paced(minIntervalMs, fn) {
  const run = queue.then(async () => {
    const wait = lastCallAt + minIntervalMs - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCallAt = Date.now();
    return fn();
  });
  queue = run.catch(() => {});
  return run;
}

function parseError(status, body) {
  const err = body?.error || {};
  const details = err.details || [];
  const retry = details.find((d) => String(d["@type"]).includes("RetryInfo"))?.retryDelay;
  const retryMs = retry ? Math.ceil(parseFloat(retry) * 1000) : null;
  const quota = details.find((d) => String(d["@type"]).includes("QuotaFailure"));
  const perDay = quota?.violations?.some((v) => /PerDay/i.test(v.quotaId || v.quotaMetric || ""));
  const msg = err.message || `HTTP ${status}`;
  if (status === 429 || err.status === "RESOURCE_EXHAUSTED") {
    return perDay
      ? new GeminiError(`Gemini daily quota reached: ${msg}`, { kind: "quota_daily", retryAfterMs: msUntilQuotaReset(), status })
      : new GeminiError(`Gemini rate limit: ${msg}`, { kind: "rate_limited", retryAfterMs: retryMs || 60000, status });
  }
  if (status >= 500) return new GeminiError(`Gemini temporarily unavailable: ${msg}`, { kind: "transient", status });
  if (status === 400 && /API key/i.test(msg)) return new GeminiError("The Gemini API key is invalid.", { kind: "config", status });
  if (status === 403) return new GeminiError(`Gemini refused the request (check the key and that the API is enabled): ${msg}`, { kind: "config", status });
  if (status === 404 || /no longer available|not found for API version|is not supported for generateContent/i.test(msg)) {
    // Google names the replacement in the message ("…use models/gemini-x…").
    const suggested = /use (?:models\/)?(gemini-[\w.-]+)/i.exec(msg)?.[1] || null;
    const err = new GeminiError(`Gemini model unavailable: ${msg}`, { kind: "model_unavailable", status });
    err.suggestedModel = suggested;
    return err;
  }
  return new GeminiError(`Gemini error: ${msg}`, { kind: "invalid", status });
}

/**
 * One generateContent call with retries. Returns { text, json, grounding, usage, model }.
 *   schema      — a Gemini responseSchema (JSON mode). Not combinable with grounding.
 *   grounding   — let Gemini search Google and return real, cited sources.
 */
export async function generate({ system, prompt, schema = null, grounding = false, temperature = 0.7, maxOutputTokens, model: forced, retries = 3 }) {
  const settings = await getSettings();
  const g = settings.gemini;
  const key = await geminiKey();
  if (!key) throw new GeminiError("No Gemini API key. Add it in SEO → Settings.", { kind: "config" });

  const today = await usageToday();
  if (today.requests >= g.dailyRequestLimit) {
    throw new GeminiError(`Daily Gemini request budget (${g.dailyRequestLimit}) used up; resumes after the quota resets.`, { kind: "quota_daily", retryAfterMs: msUntilQuotaReset() });
  }

  const models = forced ? [forced] : [...new Set([g.model, g.fallbackModel].filter(Boolean))];
  let lastError;
  for (let m = 0; m < models.length; m++) {
    const model = models[m];
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await paced(g.minIntervalMs, () => callOnce({ key, model, system, prompt, schema, grounding, temperature, maxOutputTokens: maxOutputTokens || g.maxOutputTokens }));
      } catch (e) {
        lastError = e;
        if (!(e instanceof GeminiError)) throw e;
        if (e.kind === "config" || e.kind === "blocked") throw e;
        if (e.kind === "model_unavailable") {
          // Model retired: switch to Google's suggested replacement (and remember it),
          // otherwise fall through to the fallback model.
          if (e.suggestedModel && !models.includes(e.suggestedModel)) {
            models.splice(m + 1, 0, e.suggestedModel);
            if (model === g.model && !forced) await saveSettings({ gemini: { model: e.suggestedModel } }).catch(() => {});
          }
          break;
        }
        if (e.kind === "quota_daily") break; // try the fallback model, which has its own quota
        if (e.kind === "rate_limited" || e.kind === "transient") {
          if (attempt === retries) break;
          const backoff = e.kind === "rate_limited" ? Math.min(e.retryAfterMs || 30000, 90000) : 2000 * 2 ** attempt + Math.random() * 1000;
          await new Promise((r) => setTimeout(r, backoff));
          continue;
        }
        if (e.kind === "invalid" && attempt < 1) continue; // one retry for malformed JSON etc.
        break;
      }
    }
  }
  if (lastError?.kind === "model_unavailable") {
    throw new GeminiError(`${lastError.message} — set an available model in SEO → Settings → Gemini usage.`, { kind: "config", status: 404 });
  }
  throw lastError;
}

async function callOnce({ key, model, system, prompt, schema, grounding, temperature, maxOutputTokens }) {
  const body = {
    ...(system && { systemInstruction: { parts: [{ text: system }] } }),
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens,
      ...(schema && { responseMimeType: "application/json", responseSchema: schema }),
    },
    ...(grounding && { tools: [{ google_search: {} }] }),
  };
  let res, data;
  try {
    res = await fetch(`${BASE()}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180000),
      cache: "no-store",
    });
    data = await res.json().catch(() => ({}));
  } catch (e) {
    await bump({ requests: 1, errors: 1 });
    throw new GeminiError(`Could not reach Gemini: ${e.message}`, { kind: "transient" });
  }
  if (!res.ok) {
    const err = parseError(res.status, data);
    await bump({ requests: 1, errors: 1, ...(err.kind === "rate_limited" || err.kind === "quota_daily" ? { rateLimited: 1 } : {}) });
    throw err;
  }
  const usage = data.usageMetadata || {};
  await bump({ requests: 1, inputTokens: usage.promptTokenCount || 0, outputTokens: usage.candidatesTokenCount || 0 });

  if (data.promptFeedback?.blockReason) throw new GeminiError(`Gemini blocked the prompt (${data.promptFeedback.blockReason}).`, { kind: "blocked" });
  const cand = data.candidates?.[0];
  if (!cand) throw new GeminiError("Gemini returned no answer.", { kind: "transient" });
  if (cand.finishReason === "MAX_TOKENS") throw new GeminiError("Gemini's answer was cut off (too long).", { kind: "truncated" });
  if (["SAFETY", "RECITATION", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII"].includes(cand.finishReason)) {
    throw new GeminiError(`Gemini stopped the answer (${cand.finishReason}).`, { kind: cand.finishReason === "RECITATION" ? "invalid" : "blocked" });
  }
  const text = (cand.content?.parts || []).map((p) => p.text || "").join("").trim();
  if (!text) throw new GeminiError("Gemini returned an empty answer.", { kind: "transient" });

  let json = null;
  if (schema) {
    try {
      json = JSON.parse(text);
    } catch {
      throw new GeminiError("Gemini returned malformed JSON.", { kind: "invalid" });
    }
  }
  const gm = cand.groundingMetadata;
  const groundingInfo = gm
    ? {
        queries: gm.webSearchQueries || [],
        chunks: (gm.groundingChunks || []).map((c) => ({ uri: c.web?.uri, title: c.web?.title })).filter((c) => c.uri),
        supports: (gm.groundingSupports || []).map((s) => ({ text: s.segment?.text, chunks: s.groundingChunkIndices || [] })),
      }
    : null;
  return { text, json, grounding: groundingInfo, usage, model };
}

/** Cheap call to check the key and model work (Settings → Test). */
export async function testGemini() {
  const r = await generate({ prompt: 'Reply with the JSON {"ok": true}.', schema: { type: "OBJECT", properties: { ok: { type: "BOOLEAN" } }, required: ["ok"] }, retries: 0, maxOutputTokens: 50 });
  return { ok: r.json?.ok === true, model: r.model };
}
