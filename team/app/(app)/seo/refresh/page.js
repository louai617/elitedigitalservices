import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { Card, Empty } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client-ui";
import { ScorePill } from "@/components/seo/Score";
import Markdown from "@/components/seo/Markdown";
import { publicSiteUrl } from "@/lib/seo/site";
import { applyRefresh, dismissRefresh, draftRefreshNow, scanRefresh } from "../actions";

export const metadata = { title: "Content refresh" };

export default async function RefreshPage({ searchParams }) {
  const { view } = await searchParams;
  const proposals = await db.articleRevision.findMany({ where: { kind: "refresh", status: "proposed" }, orderBy: { createdAt: "desc" }, include: { article: { select: { id: true, title: true, slug: true, seoScore: true, qualityScore: true, contentUpdatedAt: true, publishedAt: true } } } });
  const drafting = new Set((await db.automationJob.findMany({ where: { type: "refresh_draft", status: { in: ["queued", "running", "waiting"] } }, select: { payload: true } })).map((j) => j.payload?.revisionId));
  const recent = await db.articleRevision.findMany({ where: { kind: "refresh", status: { in: ["applied", "dismissed"] } }, orderBy: { createdAt: "desc" }, take: 8, include: { article: { select: { title: true } } } });
  const focus = view ? proposals.find((p) => p.id === view) : null;

  if (focus?.after) {
    return (
      <>
        <Link href="/seo/refresh" className="text-sm text-mute hover:text-gold">← All suggestions</Link>
        <div className="mt-3 mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold">Update for “{focus.article.title}”</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-mute">SEO <ScorePill value={focus.article.seoScore} /> → <ScorePill value={focus.after.seoScore} /> · Quality <ScorePill value={focus.article.qualityScore} /> → <ScorePill value={focus.after.qualityScore} /></span>
            <form action={dismissRefresh}><input type="hidden" name="id" value={focus.id} /><button className="btn btn-ghost btn-sm">Dismiss</button></form>
            <form action={applyRefresh}><input type="hidden" name="id" value={focus.id} /><ConfirmButton message="Apply this update to the live article? Its URL stays the same." className="btn btn-primary btn-sm">Apply update</ConfirmButton></form>
          </div>
        </div>
        <Card title="Why" className="mb-6"><ul className="list-disc space-y-1 ps-5 text-sm text-mute">{(focus.reasons || []).map((r, i) => <li key={i}>{r.message}</li>)}</ul></Card>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Current"><p className="mb-3 font-semibold">{focus.before.title}</p><Markdown body={focus.before.body} siteUrl={publicSiteUrl()} /></Card>
          <Card title="Proposed"><p className="mb-3 font-semibold">{focus.after.title}</p><Markdown body={focus.after.body} siteUrl={publicSiteUrl()} /></Card>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mute">Published articles are checked every Monday for outdated content, broken links, falling traffic, low CTR and new search questions. Updates are only applied when you approve them.</p>
        <form action={scanRefresh}><SubmitButton className="btn btn-primary btn-sm">Scan now</SubmitButton></form>
      </div>
      {proposals.length === 0 ? (
        <div className="card"><Empty icon={RefreshCw} title="Nothing needs refreshing">Every published article looks current.</Empty></div>
      ) : (
        <ul className="space-y-3">
          {proposals.map((p) => (
            <li key={p.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/seo/articles/${p.article.id}`} className="font-semibold hover:text-gold">{p.article.title}</Link>
                  <ul className="mt-2 list-disc space-y-0.5 ps-5 text-sm text-mute">{(p.reasons || []).map((r, i) => <li key={i}>{r.message}</li>)}</ul>
                  <p className="mt-2 text-xs text-mute">Found {fmtDateTime(p.createdAt)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {p.after ? <Link href={`/seo/refresh?view=${p.id}`} className="btn btn-primary btn-sm">Review update</Link>
                    : drafting.has(p.id) ? <span className="btn btn-ghost btn-sm opacity-70">Writing update…</span>
                    : <form action={draftRefreshNow}><input type="hidden" name="id" value={p.id} /><SubmitButton className="btn btn-primary btn-sm">Write update with AI</SubmitButton></form>}
                  <form action={dismissRefresh}><input type="hidden" name="id" value={p.id} /><button className="btn btn-ghost btn-sm">Dismiss</button></form>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <Card title="Recently handled" className="mt-8" bodyClass="">
          <ul className="divide-y divide-line">{recent.map((r) => <li key={r.id} className="flex justify-between px-5 py-2.5 text-sm"><span>{r.article.title}</span><span className="text-xs text-mute">{r.status} · {fmtDateTime(r.appliedAt || r.createdAt)}</span></li>)}</ul>
        </Card>
      )}
    </>
  );
}
