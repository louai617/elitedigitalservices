import Link from "next/link";
import { ExternalLink, Lightbulb } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDateTime, fmtShort } from "@/lib/format";
import { Badge, Card, Empty } from "@/components/ui";
import { SubmitButton } from "@/components/client-ui";
import { ScorePill } from "@/components/seo/Score";
import { addTopic, discoverNow, generateFromTopic, rescoreNow, setTopicStatus } from "../actions";

export const metadata = { title: "Topics" };

const STATUS_TONE = { DISCOVERED: "slate", ANALYZING: "blue", SELECTED: "blue", GENERATING: "gold", AWAITING_APPROVAL: "violet", PUBLISHED: "green", REJECTED: "red" };
const STATUS_LABEL = { DISCOVERED: "Discovered", ANALYZING: "Analysing", SELECTED: "Selected", GENERATING: "Generating", AWAITING_APPROVAL: "Awaiting approval", PUBLISHED: "Published", REJECTED: "Rejected" };
const FACTOR = { demand: "Search demand", relevance: "Relevance to EMS", intent: "Intent & business potential", momentum: "Trend momentum", competition: "Ranking opportunity", freshness: "Freshness" };
const FORMAT_LABEL = { cost_guide: "Cost guide", how_to_choose: "How to choose", comparison: "Comparison", industry_playbook: "Industry playbook", problem: "Problem → fix", how_to: "How-to", checklist: "Checklist", local_practical: "Local guide", seasonal: "Seasonal" };
const SOURCE = { search_playbook: "Search playbook", seasonal: "Seasonal calendar", google_trends: "Google Trends", google_news: "Google News", rss: "Publication feed", reddit: "Reddit", search_console: "Search Console", manual: "Added manually", grounding: "Google Search" };

export default async function TopicsPage({ searchParams }) {
  const sp = await searchParams;
  const status = sp.status || "DISCOVERED";
  const sort = sp.sort === "date" ? { discoveredAt: "desc" } : [{ score: { sort: "desc", nulls: "last" } }, { discoveredAt: "desc" }];
  const [topics, categories, counts] = await Promise.all([
    db.seoTopic.findMany({
      where: { ...(status !== "ALL" && { status }), ...(sp.category && { categoryId: sp.category }), ...(sp.source && { discoverySource: sp.source }), ...(sp.lang && { language: sp.lang }) },
      orderBy: sort, take: 100, include: { category: true, articles: { select: { id: true, status: true }, take: 1 } },
    }),
    db.insightCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.seoTopic.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s) => counts.find((c) => c.status === s)?._count || 0;
  const q = (extra) => `/seo/topics?${new URLSearchParams(Object.entries({ status, category: sp.category, source: sp.source, lang: sp.lang, sort: sp.sort, ...extra }).filter(([, v]) => v))}`;

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["DISCOVERED", "SELECTED", "GENERATING", "AWAITING_APPROVAL", "PUBLISHED", "REJECTED", "ALL"].map((s) => (
            <Link key={s} href={q({ status: s })} className={`rounded-full border px-3 py-1 text-xs ${status === s ? "border-gold bg-gold/10 text-gold" : "border-line text-mute hover:text-bone"}`}>
              {s === "ALL" ? "All" : STATUS_LABEL[s]}{s !== "ALL" && ` · ${count(s)}`}
            </Link>
          ))}
        </div>
        <div className="flex gap-2">
          <form action={rescoreNow}><SubmitButton className="btn btn-ghost btn-sm">Re-score</SubmitButton></form>
          <form action={discoverNow}><SubmitButton className="btn btn-primary btn-sm">Discover now</SubmitButton></form>
        </div>
      </div>

      <form className="mb-5 flex flex-wrap gap-2" action="/seo/topics">
        <input type="hidden" name="status" value={status} />
        <select name="category" defaultValue={sp.category || ""} className="input w-auto py-1.5 text-sm"><option value="">All categories</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select name="source" defaultValue={sp.source || ""} className="input w-auto py-1.5 text-sm"><option value="">All sources</option>{Object.entries(SOURCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select name="lang" defaultValue={sp.lang || ""} className="input w-auto py-1.5 text-sm"><option value="">All languages</option><option value="en">English</option><option value="ar">Arabic</option></select>
        <select name="sort" defaultValue={sp.sort || "score"} className="input w-auto py-1.5 text-sm"><option value="score">Highest score</option><option value="date">Newest</option></select>
        <button className="btn btn-ghost btn-sm">Apply</button>
      </form>

      {topics.length === 0 ? (
        <div className="card"><Empty icon={Lightbulb} title="No topics here">Run “Discover now” to research today's opportunities.</Empty></div>
      ) : (
        <ul className="space-y-3">
          {topics.map((t) => {
            const sources = Array.isArray(t.sources) ? t.sources : [];
            const bd = t.scoreBreakdown || {};
            return (
              <li key={t.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-start gap-4 p-4 sm:p-5">
                  <div className="pt-0.5"><ScorePill value={t.score} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{t.title}</p>
                    <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute">
                      <span>🔑 <span className="text-bone">{t.primaryKeyword}</span></span>
                      {t.category && <span>{t.category.name}</span>}
                      <span>{t.searchIntent || "intent ?"}</span>
                      <span>{t.language.toUpperCase()} · {t.location}</span>
                      <span>{SOURCE[t.discoverySource] || t.discoverySource}</span>
                      {t.trend?.format && <span className="text-gold">{FORMAT_LABEL[t.trend.format] || t.trend.format}</span>}
                      {t.trend?.season && <span className="text-gold">{t.trend.season.event} · in {t.trend.season.inDays}d</span>}
                      <span>{fmtShort(t.discoveredAt)}</span>
                    </p>
                    <p className="mt-1.5 text-xs text-mute">
                      Volume: {t.searchVolume != null ? <span className="text-bone">{t.searchVolume.toLocaleString()}/mo</span> : <span className="italic">not available</span>}
                      {" · "}Competition: {t.competition ? <span className="text-bone">{t.competition.toLowerCase()}{t.competitionIndex != null ? ` (${t.competitionIndex})` : ""}</span> : <span className="italic">not available</span>}
                      {t.trend?.approxTraffic && <> · Trends: <span className="text-bone">{t.trend.approxTraffic}</span></>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Badge>
                    {t.articles[0] && <Link href={`/seo/articles/${t.articles[0].id}`} className="btn btn-ghost btn-sm">Article</Link>}
                    {["DISCOVERED", "SELECTED", "REJECTED"].includes(t.status) && (
                      <form action={generateFromTopic}><input type="hidden" name="id" value={t.id} /><SubmitButton className="btn btn-primary btn-sm" pendingText="Queued…">Generate now</SubmitButton></form>
                    )}
                    {t.status === "DISCOVERED" && <form action={setTopicStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="REJECTED" /><button className="btn btn-ghost btn-sm">Reject</button></form>}
                    {t.status === "REJECTED" && <form action={setTopicStatus}><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value="DISCOVERED" /><button className="btn btn-ghost btn-sm">Restore</button></form>}
                  </div>
                </div>
                <details className="border-t border-line">
                  <summary className="cursor-pointer px-5 py-2.5 text-xs text-mute hover:text-bone">Score breakdown, keywords, questions and {sources.length} source{sources.length === 1 ? "" : "s"}</summary>
                  <div className="grid gap-5 px-5 pb-5 lg:grid-cols-3">
                    <div>
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-mute">Score</p>
                      <ul className="space-y-1.5 text-xs">
                        {Object.entries(FACTOR).map(([k, label]) => {
                          const f = bd[k];
                          return (
                            <li key={k}>
                              <div className="flex justify-between"><span>{label} <span className="text-mute">· {f?.weight ?? 0}%</span></span><span className={f?.available ? "font-semibold" : "italic text-mute"}>{f?.available ? f.value : "n/a"}</span></div>
                              {f?.note && <p className="text-[11px] text-mute">{f.note}</p>}
                            </li>
                          );
                        })}
                      </ul>
                      {t.trend?.reasoning && <p className="mt-3 text-[11px] text-mute">Why people search this: {t.trend.reasoning}</p>}
                    </div>
                    <div className="text-xs">
                      <p className="mb-2 font-semibold uppercase tracking-wider text-mute">Keywords</p>
                      <div className="flex flex-wrap gap-1.5">{[t.primaryKeyword, ...t.secondaryKeywords].map((k) => <span key={k} className="rounded-full bg-white/5 px-2 py-0.5">{k}</span>)}</div>
                      {t.audience && <p className="mt-3 text-mute">Audience: <span className="text-bone">{t.audience}</span></p>}
                      {t.questions.length > 0 && (<><p className="mb-1 mt-3 font-semibold uppercase tracking-wider text-mute">Questions (from sources)</p><ul className="list-disc space-y-0.5 ps-4 text-mute">{t.questions.map((x) => <li key={x}>{x}</li>)}</ul></>)}
                    </div>
                    <div className="text-xs">
                      <p className="mb-2 font-semibold uppercase tracking-wider text-mute">Sources</p>
                      <ul className="space-y-2">{sources.map((s, i) => (
                        <li key={i}>
                          {s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-start gap-1 hover:text-gold"><ExternalLink size={11} className="mt-0.5 shrink-0" />{s.title}</a> : s.title}
                          <p className="text-[11px] text-mute">{SOURCE[s.kind] || s.kind}{s.publisher ? ` · ${s.publisher}` : ""}{s.publishedAt ? ` · ${fmtDateTime(s.publishedAt)}` : ""}</p>
                        </li>
                      ))}</ul>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}

      <Card title="Add a topic yourself" className="mt-8">
        <form action={addTopic} className="grid gap-3 md:grid-cols-[2fr_1.4fr_1fr_auto_auto]">
          <input name="title" required placeholder="Working title" className="input" />
          <input name="keyword" required placeholder="Primary keyword" className="input" />
          <select name="categoryId" className="input"><option value="">Category…</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select name="language" className="input"><option value="en">EN</option><option value="ar">AR</option></select>
          <SubmitButton className="btn btn-primary">Add</SubmitButton>
        </form>
        <p className="mt-2 text-xs text-mute">Manual topics have no sources yet — research gathers them when the article is generated.</p>
      </Card>
    </>
  );
}
