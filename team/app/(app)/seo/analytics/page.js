import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { db } from "@/lib/db";
import { googleStatus } from "@/lib/seo/google";
import { articleMetrics, hasSearchData, opportunities, searchSummary } from "@/lib/seo/gsc";
import { getSettings } from "@/lib/seo/settings";
import { publicSiteUrl } from "@/lib/seo/site";
import { Card, Empty } from "@/components/ui";
import { SubmitButton } from "@/components/client-ui";
import { addTopic, syncGscNow } from "../actions";

export const metadata = { title: "Search analytics" };
const pct = (n) => `${(n * 100).toFixed(1)}%`;
const COUNTRY = new Intl.DisplayNames(["en"], { type: "region" });
const country = (c) => { try { return COUNTRY.of(c.toUpperCase().slice(0, 2)) || c; } catch { return c; } };

function Bars({ series }) {
  if (!series.length) return null;
  const max = Math.max(...series.map((s) => s.clicks), 1);
  const maxI = Math.max(...series.map((s) => s.impressions), 1);
  return (
    <div>
      <div className="flex h-40 items-end gap-[3px]">
        {series.map((s) => (
          <div key={s.date} className="group relative flex h-full flex-1 flex-col justify-end" title={`${s.date}: ${s.clicks} clicks, ${s.impressions} impressions`}>
            <div className="absolute bottom-0 w-full rounded-t bg-white/[0.06]" style={{ height: `${(s.impressions / maxI) * 100}%` }} />
            <div className="relative w-full rounded-t bg-gold" style={{ height: `${(s.clicks / max) * 100}%`, minHeight: s.clicks ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-mute"><span>{series[0].date}</span><span className="flex gap-3"><span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-gold" />Clicks</span><span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-white/20" />Impressions</span></span><span>{series.at(-1).date}</span></div>
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-mute"><tr className="border-b border-line">{head.map((h, i) => <th key={h} className={`py-2 font-medium ${i ? "px-2 text-right" : "pr-2 text-left"}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i} className="border-b border-line/50 last:border-0">{r.map((c, j) => <td key={j} className={`py-2 ${j ? "px-2 text-right text-mute" : "max-w-0 truncate pr-2"}`}>{c}</td>)}</tr>)}</tbody>
    </table>
  );
}

export default async function AnalyticsPage({ searchParams }) {
  const sp = await searchParams;
  const days = [7, 28, 90].includes(Number(sp.days)) ? Number(sp.days) : 28;
  const [google, settings, data] = await Promise.all([googleStatus(), getSettings(), hasSearchData()]);
  const lastSync = await db.automationJob.findFirst({ where: { type: "gsc_sync", status: "succeeded" }, orderBy: { finishedAt: "desc" } });

  if (!data) {
    return (
      <div className="card"><Empty icon={BarChart3} title={google.connected ? "No Search Console data yet" : "Search Console isn't connected"}>
        {google.connected
          ? (settings.gscSiteUrl ? <>Run the first sync — data appears within a minute.<form action={syncGscNow} className="mt-4"><SubmitButton>Sync now</SubmitButton></form></> : <>Choose the property in <Link href="/seo/settings#integrations" className="text-gold">Settings</Link>.</>)
          : <>Connect it in <Link href="/seo/settings#integrations" className="text-gold">Settings → Integrations</Link> to see real clicks, impressions, CTR, positions, queries, countries and devices. Nothing here is estimated.</>}
      </Empty></div>
    );
  }

  const site = publicSiteUrl();
  const [s, opp, perArticle, articles] = await Promise.all([searchSummary(days), opportunities(), articleMetrics(days), db.insightArticle.findMany({ where: { status: "PUBLISHED" }, select: { id: true, slug: true, title: true } })]);
  const categories = await db.insightCategory.findMany({ where: { enabled: true }, orderBy: { sortOrder: "asc" } });
  const byArticle = articles.map((a) => ({ ...a, m: perArticle.get(`/blog/${a.slug}`) || perArticle.get(`/blog/${encodeURIComponent(a.slug)}`) || { clicks: 0, impressions: 0, ctr: 0, position: null } })).sort((x, y) => y.m.clicks - x.m.clicks || y.m.impressions - x.m.impressions);
  const short = (u) => { try { return new URL(u).pathname; } catch { return u; } };

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">{[7, 28, 90].map((d) => <Link key={d} href={`/seo/analytics?days=${d}`} className={`rounded-full border px-3 py-1 text-xs ${days === d ? "border-gold bg-gold/10 text-gold" : "border-line text-mute"}`}>{d} days</Link>)}</div>
        <div className="flex items-center gap-3 text-xs text-mute">
          <span>{settings.gscSiteUrl}{lastSync && ` · synced ${lastSync.finishedAt.toISOString().slice(0, 16).replace("T", " ")} UTC`} · data lags ~2 days</span>
          <form action={syncGscNow}><SubmitButton className="btn btn-ghost btn-sm">Sync now</SubmitButton></form>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[["Clicks", s.clicks.toLocaleString()], ["Impressions", s.impressions.toLocaleString()], ["Average CTR", pct(s.ctr)], ["Average position", s.position ? s.position.toFixed(1) : "—"]].map(([k, v]) => (
          <div key={k} className="card p-5"><p className="text-2xl font-bold">{v}</p><p className="text-xs uppercase tracking-wider text-mute">{k}</p></div>
        ))}
      </div>
      <Card title="Performance over time" className="mb-6"><Bars series={s.series} /></Card>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card title="Top queries"><Table head={["Query", "Clicks", "Impr.", "Pos."]} rows={s.topQueries.map((q) => [q.query, q.clicks, q.impressions, q.position?.toFixed(1)])} /></Card>
        <Card title="Top pages"><Table head={["Page", "Clicks", "Impr."]} rows={s.topPages.map((p) => [<a key={p.page} href={p.page} target="_blank" className="hover:text-gold">{decodeURIComponent(short(p.page))}</a>, p.clicks, p.impressions])} /></Card>
        <Card title="Countries"><Table head={["Country", "Clicks", "Impr."]} rows={s.countries.map((c) => [country(c.country), c.clicks, c.impressions])} /></Card>
        <Card title="Devices"><Table head={["Device", "Clicks", "Impr."]} rows={s.devices.map((d) => [d.device.toLowerCase(), d.clicks, d.impressions])} /></Card>
      </div>

      <Card title="Performance by article" className="mb-6" bodyClass="overflow-x-auto p-5">
        <Table head={["Article", "Clicks", "Impr.", "CTR", "Pos."]} rows={byArticle.map((a) => [<Link key={a.id} href={`/seo/articles/${a.id}`} className="hover:text-gold">{a.title}</Link>, a.m.clicks, a.m.impressions, pct(a.m.ctr), a.m.position?.toFixed(1) ?? "—"])} />
      </Card>

      <h2 className="mb-1 text-lg font-semibold">Opportunities</h2>
      <p className="mb-4 text-sm text-mute">From your real Search Console data. Search Console reports your own impressions and positions — not search volume, and not guaranteed rankings.</p>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="High impressions, low CTR — improve title & description">
          {opp.lowCtr.length ? <Table head={["Query → page", "Impr.", "CTR", "Pos."]} rows={opp.lowCtr.map((r) => [<span key={r.query}>{r.query} <span className="text-mute">→ {decodeURIComponent(short(r.page))}</span></span>, r.impressions, pct(r.ctr), r.position.toFixed(1)])} /> : <p className="text-sm text-mute">None right now.</p>}
        </Card>
        <Card title="Close to page one (positions 8–20)">
          {opp.nearPage1.length ? <Table head={["Query → page", "Impr.", "Pos."]} rows={opp.nearPage1.map((r) => [<span key={r.query}>{r.query} <span className="text-mute">→ {decodeURIComponent(short(r.page))}</span></span>, r.impressions, r.position.toFixed(1)])} /> : <p className="text-sm text-mute">None right now.</p>}
        </Card>
        <Card title="Losing traffic (two-week comparison)">
          {opp.declining.length ? <Table head={["Page", "Before", "After", "Change"]} rows={opp.declining.map((d) => [decodeURIComponent(short(d.page)), d.before, d.after, `${Math.round(d.change * 100)}%`])} /> : <p className="text-sm text-mute">No significant drops.</p>}
          {opp.declining.length > 0 && <Link href="/seo/refresh" className="mt-3 inline-block text-xs text-gold hover:underline">Review in Refresh →</Link>}
        </Card>
        <Card title="Searches with no article yet — content gaps">
          {opp.gaps.length ? (
            <ul className="divide-y divide-line">{opp.gaps.map((g) => (
              <li key={g.query} className="flex items-center gap-2 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{g.query} <span className="text-xs text-mute">· {g.impressions} impr.{g.position ? ` · pos ${g.position.toFixed(0)}` : ""}</span></span>
                <form action={addTopic} className="flex gap-1">
                  <input type="hidden" name="title" value={g.query} /><input type="hidden" name="keyword" value={g.query} /><input type="hidden" name="source" value="search_console" /><input type="hidden" name="impressions" value={g.impressions} />
                  <select name="categoryId" className="input w-32 py-1 text-xs">{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  <SubmitButton className="btn btn-ghost btn-sm">Add topic</SubmitButton>
                </form>
              </li>
            ))}</ul>
          ) : <p className="text-sm text-mute">No gaps found.</p>}
        </Card>
      </div>
    </>
  );
}
