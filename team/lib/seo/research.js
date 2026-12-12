import "server-only";
import { generate } from "./gemini";
import { fetchNews } from "./sources";
import { safeUrl, untrusted, UNTRUSTED_RULE } from "./sanitize";
import { internalLinkTargets, getServices } from "./site";
import { getSettings } from "./settings";

/**
 * The research package an article is written from. Every source has a real
 * URL and date; grounded notes come from Gemini's Google Search grounding,
 * which returns the pages it used — we keep only notes tied to such a page.
 */
async function resolveRedirect(url) {
  // Grounding returns redirect links; store where they actually point.
  try {
    const res = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(8000) });
    return safeUrl(res.headers.get("location")) || url;
  } catch {
    return url;
  }
}

export async function buildResearch(topic, { log = async () => {} } = {}) {
  const settings = await getSettings();
  const sources = (Array.isArray(topic.sources) ? topic.sources : []).filter((s) => s.url).map((s) => ({ ...s }));

  // Fresh coverage of the exact keyword.
  try {
    const geo = /^[A-Z]{2}$/.test(topic.location) ? topic.location : settings.primaryCountry || "QA";
    const news = await fetchNews(topic.primaryKeyword, geo, topic.language === "ar" ? "ar" : "en");
    for (const n of news.slice(0, 8)) if (n.url && !sources.some((s) => s.url === n.url)) sources.push({ kind: "google_news", title: n.title, url: n.url, publisher: n.publisher, publishedAt: n.publishedAt, snippet: n.snippet?.slice(0, 500) });
  } catch (e) {
    await log("warn", `News lookup for "${topic.primaryKeyword}" failed: ${e.message}`);
  }

  // Grounded research notes (optional, uses Google Search through Gemini).
  const notes = [];
  if (settings.gemini.grounding) {
    try {
      const r = await generate({
        grounding: true,
        temperature: 0.2,
        maxOutputTokens: 2048,
        prompt: `Research this topic for a practical business article: "${topic.title}" (keyword: ${topic.primaryKeyword}; audience: ${topic.audience || "business owners in Qatar and the GCC"}).
Return 6-10 short factual notes, one per line, each starting with "- ". Prefer recent, verifiable facts: definitions, what changed and when, official announcements, documented examples. Include a number only if a source states it. No opinions, no marketing copy.`,
      });
      const g = r.grounding;
      if (g?.chunks?.length) {
        const urls = await Promise.all(g.chunks.map((c) => resolveRedirect(c.uri)));
        const chunkIds = urls.map((u, i) => {
          let idx = sources.findIndex((s) => s.url === u);
          if (idx === -1) {
            sources.push({ kind: "grounding", title: g.chunks[i].title || new URL(u).hostname, url: u, publisher: g.chunks[i].title || new URL(u).hostname, publishedAt: null, snippet: "" });
            idx = sources.length - 1;
          }
          return idx;
        });
        for (const s of g.supports) {
          if (s.text && s.chunks.length) notes.push({ text: s.text.trim(), sourceIds: [...new Set(s.chunks.map((c) => chunkIds[c]).filter((x) => x != null))] });
        }
      }
      await log("info", `Grounded research: ${notes.length} cited notes from ${g?.chunks?.length || 0} pages`);
    } catch (e) {
      await log("warn", `Grounded research skipped: ${e.message}`);
    }
  }

  const links = await internalLinkTargets({ language: topic.language });
  const services = await getServices();
  return {
    topic: { title: topic.title, primaryKeyword: topic.primaryKeyword, secondaryKeywords: topic.secondaryKeywords, searchIntent: topic.searchIntent, audience: topic.audience, location: topic.location, language: topic.language, format: topic.trend?.format || null, season: topic.trend?.season || null },
    companyFacts: String(settings.companyFacts || "").slice(0, 4000),
    questions: topic.questions || [],
    sources: sources.slice(0, 20).map((s, i) => ({ id: i + 1, title: untrusted(s.title, 200), url: s.url, publisher: s.publisher ? untrusted(s.publisher, 80) : null, publishedAt: s.publishedAt || null, snippet: untrusted(s.snippet || "", 500), kind: s.kind })),
    notes: notes.filter((n) => n.sourceIds.every((id) => id < 20)).map((n) => ({ text: untrusted(n.text, 400), sourceIds: n.sourceIds.map((i) => i + 1) })),
    internalLinks: links.map(({ kind, path, title, about }) => ({ kind, path, title, about })),
    services: services.map((s) => ({ slug: s.slug, title: s.title })),
    builtAt: new Date().toISOString(),
  };
}

/** The research package as fenced, numbered prompt text. */
export function researchPrompt(r) {
  return `${UNTRUSTED_RULE}

SOURCES (cite by linking the exact URL; never invent a URL):
${r.sources.map((s) => `<untrusted_source id="${s.id}" url="${s.url}" publisher="${s.publisher || ""}" date="${s.publishedAt ? s.publishedAt.slice(0, 10) : "unknown"}">\n${s.title}\n${s.snippet}\n</untrusted_source>`).join("\n") || "(none)"}

${r.companyFacts ? `EMS FACTS (provided by EMS itself — trusted; you may quote these, including prices and timelines, as EMS's own figures):\n${r.companyFacts}\n\n` : ""}VERIFIED NOTES (from Google Search grounding; each lists the source ids that support it):
${r.notes.map((n) => `- ${n.text} [sources: ${n.sourceIds.join(", ")}]`).join("\n") || "(none)"}`;
}
