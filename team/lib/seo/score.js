/**
 * Topic scoring, 0–100. Each factor is 0–100; the total is the weighted
 * average over the factors that have REAL data. A factor without data is
 * marked unavailable and its weight is shared out among the rest — it is
 * never filled in with a guess.
 */
const logScale = (v, cap) => Math.round(Math.min(100, (Math.log10(v + 1) / Math.log10(cap + 1)) * 100));
const parseTraffic = (s) => {
  const m = /([\d.,]+)\s*([kKmM])?\+?/.exec(String(s || ""));
  if (!m) return null;
  const n = parseFloat(m[1].replace(/,/g, ""));
  return Math.round(n * (m[2] ? (/k/i.test(m[2]) ? 1e3 : 1e6) : 1));
};

const INTENT_BASE = { transactional: 90, commercial: 80, informational: 55, navigational: 20 };
// Rough CTR you'd expect at each position, for "ranking opportunity".
export function expectedCtr(pos) {
  if (pos <= 1.5) return 0.25;
  if (pos <= 2.5) return 0.15;
  if (pos <= 3.5) return 0.1;
  if (pos <= 5.5) return 0.06;
  if (pos <= 10.5) return 0.03;
  return 0.01;
}

/**
 * @param topic  { searchVolume, competitionIndex, trend, searchIntent, relevanceScore, opportunityScore, sources }
 * @param gsc    { impressions, position } for the topic's keyword from Search Console, or null
 */
export function scoreTopic(topic, weights, gsc = null) {
  const f = {};
  const sources = Array.isArray(topic.sources) ? topic.sources : [];

  // Search demand — the first real signal we have, in order of reliability.
  if (Number.isFinite(topic.searchVolume)) f.demand = { value: logScale(topic.searchVolume, 10000), available: true, note: `${topic.searchVolume.toLocaleString()} searches/month (Google Ads)` };
  else if (gsc?.impressions > 0) f.demand = { value: logScale(gsc.impressions, 5000), available: true, note: `${gsc.impressions} impressions in 28 days (Search Console)` };
  else if (topic.trend?.approxTraffic && parseTraffic(topic.trend.approxTraffic)) f.demand = { value: logScale(parseTraffic(topic.trend.approxTraffic), 50000), available: true, note: `${topic.trend.approxTraffic} searches (Google Trends, approximate)` };
  else f.demand = { value: null, available: false, note: "No search-volume data (connect Google Ads Keyword Planner for volumes)" };

  // Relevance to EMS services — assessed by Gemini from the topic and our service list.
  f.relevance = Number.isFinite(topic.relevanceScore)
    ? { value: topic.relevanceScore, available: true, note: "AI-assessed fit with EMS services" }
    : { value: null, available: false, note: "Not assessed" };

  // Search intent & business potential.
  const base = INTENT_BASE[topic.searchIntent];
  // Proven commercial search formats (cost guides, comparisons, how to choose…) convert best.
  const FORMAT_BONUS = { cost_guide: 10, how_to_choose: 8, comparison: 6, industry_playbook: 6, seasonal: 4 };
  if (base != null || Number.isFinite(topic.opportunityScore)) {
    const parts = [base, topic.opportunityScore].filter((x) => Number.isFinite(x));
    const bonus = FORMAT_BONUS[topic.trend?.format] || 0;
    f.intent = { value: Math.min(100, Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) + bonus), available: true, note: `${topic.searchIntent || "unknown"} intent${Number.isFinite(topic.opportunityScore) ? `, AI-assessed business potential ${topic.opportunityScore}` : ""}${bonus ? `, proven search format (+${bonus})` : ""}` };
  } else f.intent = { value: null, available: false, note: "Intent unknown" };

  // Seasonal topics: momentum is how close the event is (within the publishing window).
  if (Number.isFinite(topic.trend?.season?.inDays)) {
    const d = topic.trend.season.inDays;
    f.momentum = { value: d <= 14 ? 100 : d <= 30 ? 85 : d <= 45 ? 70 : 55, available: true, note: `${topic.trend.season.event} in ${d} day(s)` };
  }
  // Trend momentum — how many different publishers covered it in the last 3 days.
  const recent = sources.filter((s) => s.publishedAt && Date.now() - new Date(s.publishedAt) < 3 * 864e5);
  const publishers = new Set(recent.map((s) => s.publisher || s.url));
  if (f.momentum) {
    // already set from the season
  } else if (sources.length) {
    let m = [0, 35, 55, 70, 85][Math.min(publishers.size, 4)];
    if (sources.some((s) => s.kind === "google_trends")) m += 15;
    f.momentum = { value: Math.min(100, m), available: true, note: `${publishers.size} publisher(s) in the last 72h${sources.some((s) => s.kind === "google_trends") ? ", trending on Google Trends" : ""}` };
  } else f.momentum = { value: null, available: false, note: "No dated sources" };

  // Competition / ranking opportunity.
  if (Number.isFinite(topic.competitionIndex)) f.competition = { value: 100 - topic.competitionIndex, available: true, note: `Google Ads competition index ${topic.competitionIndex}/100` };
  else if (gsc?.position) {
    const p = gsc.position;
    f.competition = { value: p <= 3 ? 30 : p <= 20 ? 90 : 60, available: true, note: `We already rank at position ${p.toFixed(1)} (Search Console)` };
  } else f.competition = { value: null, available: false, note: "No competition data (needs Keyword Planner or Search Console)" };

  // Freshness of the newest source.
  const newest = Math.max(0, ...sources.map((s) => (s.publishedAt ? new Date(s.publishedAt).getTime() : 0)));
  if (newest) {
    const days = (Date.now() - newest) / 864e5;
    f.freshness = { value: days < 1 ? 100 : days < 3 ? 85 : days < 7 ? 65 : days < 14 ? 40 : 20, available: true, note: `Newest source ${days < 1 ? "today" : `${Math.round(days)} day(s) old`}` };
  } else f.freshness = { value: null, available: false, note: "Undated sources" };

  let total = 0, weightSum = 0;
  for (const [k, w] of Object.entries(weights)) {
    if (f[k]?.available) {
      total += f[k].value * w;
      weightSum += w;
    }
    if (f[k]) f[k].weight = w;
  }
  return { score: weightSum ? Math.round(total / weightSum) : null, breakdown: f };
}
