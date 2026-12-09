import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDashed, FileText, Lightbulb, MousePointerClick, Eye, Percent, TrendingUp, XCircle } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { getSettings, geminiKey } from "@/lib/seo/settings";
import { usageToday } from "@/lib/seo/gemini";
import { googleStatus } from "@/lib/seo/google";
import { hasSearchData, searchSummary, articleMetrics } from "@/lib/seo/gsc";
import { adsStatus } from "@/lib/seo/ads";
import { ensureSeeded } from "@/lib/seo/jobs";
import { fmtDateTime } from "@/lib/format";
import { Card, Stat, Badge } from "@/components/ui";
import { SubmitButton } from "@/components/client-ui";
import { discoverNow, runDailyNow } from "./actions";

export const metadata = { title: "Overview" };

const JOB_TONE = { succeeded: "green", failed: "red", running: "gold", waiting: "violet", queued: "slate", cancelled: "slate" };
const pct = (n) => `${(n * 100).toFixed(1)}%`;

function Status({ ok, label, detail, href }) {
  const Icon = ok === true ? CheckCircle2 : ok === "partial" ? CircleDashed : XCircle;
  const tone = ok === true ? "text-emerald-300" : ok === "partial" ? "text-gold" : "text-mute";
  const body = (
    <div className="flex items-start gap-3 py-2.5">
      <Icon size={17} className={`mt-0.5 shrink-0 ${tone}`} />
      <div className="min-w-0"><p className="text-sm">{label}</p><p className="text-xs text-mute">{detail}</p></div>
    </div>
  );
  return href ? <Link href={href} className="block rounded-lg px-2 hover:bg-white/[0.03]">{body}</Link> : <div className="px-2">{body}</div>;
}

export default async function SeoOverview() {
  const me = await requireUser();
  await ensureSeeded();
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const [settings, key, usage, google, gscData, ads, published, generatedMonth, pending, topics, failed, jobs, lastRun] = await Promise.all([
    getSettings(), geminiKey(), usageToday(), googleStatus(), hasSearchData(), adsStatus(),
    db.insightArticle.count({ where: { status: "PUBLISHED" } }),
    db.insightArticle.count({ where: { createdAt: { gte: monthStart }, topicId: { not: null } } }),
    db.insightArticle.count({ where: { status: "AWAITING_APPROVAL" } }),
    db.seoTopic.count({ where: { status: "DISCOVERED" } }),
    db.automationJob.count({ where: { status: "failed", createdAt: { gte: new Date(Date.now() - 7 * 864e5) } } }),
    db.automationJob.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    db.automationJob.findFirst({ where: { type: "daily" }, orderBy: { createdAt: "desc" } }),
  ]);
  const gsc = gscData ? await searchSummary(28) : null;
  const perArticle = gscData ? await articleMetrics(28) : new Map();
  const top = gscData
    ? (await db.insightArticle.findMany({ where: { status: "PUBLISHED" }, select: { id: true, slug: true, title: true } }))
        .map((a) => ({ ...a, m: perArticle.get(`/blog/${a.slug}`) || perArticle.get(`/blog/${encodeURIComponent(a.slug)}`) }))
        .filter((a) => a.m?.clicks || a.m?.impressions)
        .sort((x, y) => y.m.clicks - x.m.clicks || y.m.impressions - x.m.impressions)
        .slice(0, 5)
    : [];
  const sources = await db.researchSource.findMany({ where: { enabled: true }, select: { lastError: true, lastFetchedAt: true } });
  const sourceErrors = sources.filter((s) => s.lastError).length;

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mute">
          Mode: <span className="font-semibold text-bone capitalize">{settings.mode}</span> · {settings.mode === "manual" ? "runs only when you start it" : `daily at ${settings.publishTime} (${settings.timezone}), up to ${settings.dailyLimit} article${settings.dailyLimit === 1 ? "" : "s"}`}
          {lastRun && <> · last run {fmtDateTime(lastRun.createdAt)} <Badge tone={JOB_TONE[lastRun.status]}>{lastRun.status}</Badge></>}
        </p>
        <div className="flex gap-2">
          <form action={discoverNow}><SubmitButton className="btn btn-ghost">Discover topics now</SubmitButton></form>
          <form action={runDailyNow}><SubmitButton>Run today's cycle</SubmitButton></form>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={FileText} label="Published" value={published} href="/seo/articles?status=PUBLISHED" />
        <Stat icon={TrendingUp} label="Generated this month" value={generatedMonth} href="/seo/articles" />
        <Stat icon={AlertTriangle} label="Awaiting approval" value={pending} href="/seo/articles?status=AWAITING_APPROVAL" />
        <Stat icon={Lightbulb} label="Topics to review" value={topics} href="/seo/topics" />
      </div>

      {gsc ? (
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Stat icon={MousePointerClick} label="Organic clicks · 28d" value={gsc.clicks.toLocaleString()} href="/seo/analytics" />
          <Stat icon={Eye} label="Impressions · 28d" value={gsc.impressions.toLocaleString()} href="/seo/analytics" />
          <Stat icon={Percent} label="Average CTR" value={pct(gsc.ctr)} href="/seo/analytics" />
          <Stat icon={TrendingUp} label="Average position" value={gsc.position ? gsc.position.toFixed(1) : "—"} href="/seo/analytics" />
        </div>
      ) : (
        <div className="card mb-6 flex flex-wrap items-center justify-between gap-3 p-5">
          <p className="text-sm text-mute">Organic clicks, impressions, CTR and positions appear here once Google Search Console is connected and synced. Nothing is estimated in the meantime.</p>
          <Link href="/seo/settings#integrations" className="btn btn-ghost btn-sm">Connect Search Console</Link>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Top articles · last 28 days" bodyClass="">
            {!gsc ? <p className="px-5 py-5 text-sm text-mute">Needs Search Console data.</p> : top.length === 0 ? <p className="px-5 py-5 text-sm text-mute">No search traffic to articles yet.</p> : (
              <table className="w-full text-sm">
                <thead className="text-xs text-mute"><tr className="border-b border-line"><th className="px-5 py-2 text-left font-medium">Article</th><th className="px-3 text-right font-medium">Clicks</th><th className="px-3 text-right font-medium">Impr.</th><th className="px-5 text-right font-medium">Pos.</th></tr></thead>
                <tbody>{top.map((a) => (
                  <tr key={a.id} className="border-b border-line/60 last:border-0"><td className="max-w-0 truncate px-5 py-2.5"><Link href={`/seo/articles/${a.id}`} className="hover:text-gold">{a.title}</Link></td><td className="px-3 text-right">{a.m.clicks}</td><td className="px-3 text-right text-mute">{a.m.impressions}</td><td className="px-5 text-right text-mute">{a.m.position?.toFixed(1) ?? "—"}</td></tr>
                ))}</tbody>
              </table>
            )}
          </Card>
          <Card title="Recent automation" action={<Link href="/seo/jobs" className="text-xs text-gold hover:underline">All →</Link>} bodyClass="">
            {jobs.length === 0 ? <p className="px-5 py-5 text-sm text-mute">Nothing has run yet. Start with “Discover topics now”.</p> : (
              <ul className="divide-y divide-line">
                {jobs.map((j) => (
                  <li key={j.id}><Link href={`/seo/jobs?id=${j.id}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-white/[0.02]">
                    <Badge tone={JOB_TONE[j.status]}>{j.status}</Badge>
                    <span className="flex-1 truncate">{j.type.replace("_", " ")}{j.step && j.status !== "succeeded" ? ` · ${j.step}` : ""}{j.error ? <span className="text-mute"> — {j.error}</span> : ""}</span>
                    <span className="shrink-0 text-xs text-mute">{fmtDateTime(j.createdAt)}</span>
                  </Link></li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Connections">
            <Status ok={!!key} label="Gemini AI" detail={key ? `${settings.gemini.model} · ${usage.requests}/${settings.gemini.dailyRequestLimit} requests today${usage.rateLimited ? ` · ${usage.rateLimited} rate-limited` : ""}` : "No API key — add it in Settings"} href="/seo/settings#gemini" />
            <Status ok={sources.length ? (sourceErrors ? "partial" : true) : false} label="Research sources" detail={`${sources.length} enabled${sourceErrors ? ` · ${sourceErrors} with errors` : ""}`} href="/seo/settings#sources" />
            <Status ok={google.connected && settings.gscSiteUrl ? (gscData ? true : "partial") : false} label="Google Search Console" detail={google.connected ? (settings.gscSiteUrl ? (gscData ? `Synced · ${settings.gscSiteUrl}` : "Connected — waiting for the first sync") : "Connected — choose the property") : google.clientConfigured ? "Not connected" : "Needs a Google OAuth client"} href="/seo/settings#integrations" />
            <Status ok={ads.ready ? true : false} label="Keyword Planner" detail={ads.ready ? "Real search volumes on" : `Off — ${ads.missing[0] || "not configured"}`} href="/seo/settings#integrations" />
          </Card>
          <Card title="Gemini usage today">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-mute">Requests</span><span>{usage.requests} / {settings.gemini.dailyRequestLimit}</span></div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/5"><div className="h-full bg-gold" style={{ width: `${Math.min(100, (usage.requests / settings.gemini.dailyRequestLimit) * 100)}%` }} /></div>
              <div className="flex justify-between"><span className="text-mute">Tokens in / out</span><span>{usage.inputTokens.toLocaleString()} / {usage.outputTokens.toLocaleString()}</span></div>
              <div className="flex justify-between"><span className="text-mute">Errors</span><span>{usage.errors}</span></div>
              <p className="pt-1 text-xs text-mute">Free-tier quotas reset at midnight Pacific time. Jobs that hit the limit wait and resume automatically.</p>
            </div>
          </Card>
          {failed > 0 && (
            <Link href="/seo/jobs?status=failed" className="card flex items-center gap-3 border-red-400/30 p-4 text-sm text-red-200"><XCircle size={18} />{failed} failed job{failed > 1 ? "s" : ""} this week — review</Link>
          )}
        </div>
      </div>
    </>
  );
}
