import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { publicSiteUrl } from "@/lib/seo/site";
import { ARTICLE_STATUS } from "@/lib/seo/labels";
import { dohaDay, fmtDateTime, fmtShort } from "@/lib/format";
import { Badge, Card } from "@/components/ui";
import { ConfirmButton, SubmitButton } from "@/components/client-ui";
import { ScoreRing } from "@/components/seo/Score";
import { QualityIssues, SeoChecks } from "@/components/seo/Report";
import Markdown from "@/components/seo/Markdown";
import ArticleEditor from "./ArticleEditor";
import { deleteArticle, publishNow, reanalyse, regenerate, scheduleArticle, setArticleStatus, translate } from "../../actions";

export const metadata = { title: "Article" };

export default async function ArticlePage({ params, searchParams }) {
  const { id } = await params;
  const { tab = "edit" } = await searchParams;
  const me = await requireUser();
  const a = await db.insightArticle.findUnique({ where: { id }, include: { category: true, topic: { select: { id: true, title: true, score: true } }, revisions: { orderBy: { createdAt: "desc" }, take: 10 } } });
  if (!a) notFound();
  const [categories, siblings] = await Promise.all([
    db.insightCategory.findMany({ orderBy: { sortOrder: "asc" } }),
    db.insightArticle.findMany({ where: { translationGroup: a.translationGroup, NOT: { id: a.id } }, select: { id: true, language: true, title: true, status: true } }),
  ]);
  const site = publicSiteUrl();
  // Previews load media from the team app; /media/insights is served here too.
  const research = a.research || {};
  const live = a.status === "PUBLISHED";
  const tabs = [["edit", "Edit"], ["preview", "Preview"], ["seo", "SEO & quality"], ["research", `Research · ${(research.sources || []).length}`], ["history", "History"]];

  return (
    <>
      <Link href="/seo/articles" className="text-sm text-mute hover:text-gold">← Articles</Link>
      <div className="mt-3 mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-mute">
            <Badge tone={ARTICLE_STATUS[a.status][1]}>{ARTICLE_STATUS[a.status][0]}</Badge>
            <span>{a.language === "ar" ? "العربية" : "English"}</span>
            <span>{a.wordCount} words · {a.readingTime} min</span>
            {a.publishedAt && <span>Published {fmtShort(a.publishedAt)}</span>}
            {a.contentUpdatedAt && a.publishedAt && +a.contentUpdatedAt !== +a.publishedAt && <span>Updated {fmtShort(a.contentUpdatedAt)}</span>}
            {a.status === "SCHEDULED" && <span>Goes live {fmtDateTime(a.scheduledFor)}</span>}
          </div>
          <h2 className="mt-2 text-xl font-bold sm:text-2xl" dir={a.language === "ar" ? "rtl" : "ltr"}>{a.title}</h2>
          {live && <a href={`${site}/blog/${a.slug}`} target="_blank" className="mt-1 inline-flex items-center gap-1 text-xs text-gold hover:underline"><ExternalLink size={12} />{site.replace(/^https?:\/\//, "")}/blog/{decodeURIComponent(a.slug)}</a>}
        </div>
        <div className="flex items-center gap-4">
          <ScoreRing value={a.seoScore} label="SEO" size={52} />
          <ScoreRing value={a.qualityScore} label="Quality" size={52} />
        </div>
      </div>

      {/* Actions */}
      <div className="card mb-6 flex flex-wrap items-center gap-2 p-3">
        {!live && a.status !== "ARCHIVED" && <form action={publishNow}><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Publish this article on elitemedia.qa now?" className="btn btn-primary btn-sm">Approve & publish</ConfirmButton></form>}
        {!live && a.status !== "ARCHIVED" && (
          <form action={scheduleArticle} className="flex items-center gap-1.5"><input type="hidden" name="id" value={a.id} /><input type="datetime-local" name="at" required defaultValue={`${dohaDay(new Date(Date.now() + 864e5))}T08:00`} className="input w-auto py-1 text-xs" /><SubmitButton className="btn btn-ghost btn-sm">Schedule</SubmitButton></form>
        )}
        <form action={reanalyse}><input type="hidden" name="id" value={a.id} /><SubmitButton className="btn btn-ghost btn-sm" pendingText="Checking…">Re-check SEO & links</SubmitButton></form>
        {a.language === "en" && !siblings.some((s) => s.language === "ar") && <form action={translate}><input type="hidden" name="id" value={a.id} /><SubmitButton className="btn btn-ghost btn-sm">Write Arabic edition</SubmitButton></form>}
        {!live && a.topicId && <form action={regenerate}><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Archive this draft and write a new one from the same topic?" className="btn btn-ghost btn-sm">Regenerate</ConfirmButton></form>}
        {a.status === "AWAITING_APPROVAL" && <form action={setArticleStatus} className="flex items-center gap-1.5"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="REJECTED" /><input name="reason" placeholder="Reason (optional)" className="input w-40 py-1 text-xs" /><button className="btn btn-ghost btn-sm">Reject</button></form>}
        {live && <form action={setArticleStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="ARCHIVED" /><ConfirmButton message="Take this article off the website? (Its URL will return 404.)" className="btn btn-ghost btn-sm">Unpublish</ConfirmButton></form>}
        {(a.status === "ARCHIVED" || a.status === "REJECTED") && <form action={setArticleStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="DRAFT" /><button className="btn btn-ghost btn-sm">Restore as draft</button></form>}
        {!live && a.status !== "ARCHIVED" && <form action={setArticleStatus}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="status" value="ARCHIVED" /><button className="btn btn-ghost btn-sm">Archive</button></form>}
        {can(me, "manageSeoSettings") && <form action={deleteArticle} className="ml-auto"><input type="hidden" name="id" value={a.id} /><ConfirmButton message="Delete this article permanently?">Delete</ConfirmButton></form>}
      </div>

      {siblings.length > 0 && (
        <p className="mb-4 text-sm text-mute">Other editions: {siblings.map((s) => <Link key={s.id} href={`/seo/articles/${s.id}`} className="ms-2 text-gold hover:underline">{s.language.toUpperCase()} · {ARTICLE_STATUS[s.status][0]}</Link>)}</p>
      )}

      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map(([k, label]) => <Link key={k} href={`/seo/articles/${a.id}?tab=${k}`} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm ${tab === k ? "border-gold font-semibold text-gold" : "border-transparent text-mute hover:text-bone"}`}>{label}</Link>)}
      </nav>

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          {tab === "edit" && <ArticleEditor article={JSON.parse(JSON.stringify(a))} categories={categories} live={live} />}
          {tab === "preview" && (
            <article className="card p-6 sm:p-10">
              {a.image && <img src={a.image} alt={a.imageAlt || ""} className="mb-8 aspect-[40/21] w-full rounded-xl object-cover" />}
              <h1 className="mb-3 text-3xl font-bold" dir={a.language === "ar" ? "rtl" : "ltr"}>{a.title}</h1>
              <p className="mb-8 text-mute" dir={a.language === "ar" ? "rtl" : "ltr"}>{a.excerpt}</p>
              <Markdown body={a.body} siteUrl={site} dir={a.language === "ar" ? "rtl" : "ltr"} />
              {Array.isArray(a.faqs) && a.faqs.length > 0 && (
                <section className="mt-10" dir={a.language === "ar" ? "rtl" : "ltr"}><h2 className="mb-4 text-xl font-bold">FAQ</h2>{a.faqs.map((f, i) => <div key={i} className="mb-4"><p className="font-semibold">{f.question}</p><p className="text-sm text-mute">{f.answer}</p></div>)}</section>
              )}
              {Array.isArray(a.references) && a.references.length > 0 && (
                <section className="mt-8 border-t border-line pt-6"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-mute">References</h2><ol className="list-decimal space-y-1 ps-5 text-sm">{a.references.map((r, i) => <li key={i}><a href={r.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sky-300 hover:underline">{r.title}</a>{r.publisher && <span className="text-mute"> — {r.publisher}</span>}{r.publishedAt && <span className="text-mute">, {fmtShort(r.publishedAt)}</span>}</li>)}</ol></section>
              )}
            </article>
          )}
          {tab === "seo" && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title={`SEO checks · ${a.seoScore ?? "—"}/100`}><SeoChecks report={a.seoReport} /><p className="mt-4 text-[11px] text-mute">A high score means the article follows good practice. It does not guarantee Google rankings.</p></Card>
              <Card title={`Content quality · ${a.qualityScore ?? "—"}/100`}><QualityIssues report={a.qualityReport} /></Card>
            </div>
          )}
          {tab === "research" && (
            <div className="space-y-6">
              <Card title="Sources the article was written from" bodyClass="">
                {(research.sources || []).length === 0 ? <p className="px-5 py-4 text-sm text-mute">No research stored (written by hand or imported).</p> : (
                  <ol className="divide-y divide-line">{research.sources.map((s) => (
                    <li key={s.id} className="px-5 py-3 text-sm">
                      <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium hover:text-gold">[{s.id}] {s.title}</a>
                      <p className="text-xs text-mute">{s.publisher || new URL(s.url).hostname}{s.publishedAt ? ` · ${fmtDateTime(s.publishedAt)}` : " · date unknown"} · {s.kind}</p>
                      {s.snippet && <p className="mt-1 text-xs text-mute/80">{s.snippet}</p>}
                    </li>
                  ))}</ol>
                )}
              </Card>
              {(research.notes || []).length > 0 && (
                <Card title="Verified notes (Google Search grounding)"><ul className="space-y-2 text-sm">{research.notes.map((n, i) => <li key={i} className="text-mute">{n.text} <span className="text-xs text-gold">[{n.sourceIds.join(", ")}]</span></li>)}</ul></Card>
              )}
              {a.imagePrompt && <Card title="Image prompt (for a custom illustration)"><p className="text-sm text-mute">{a.imagePrompt}</p></Card>}
            </div>
          )}
          {tab === "history" && (
            <Card title="History" bodyClass="">
              {a.revisions.length === 0 ? <p className="px-5 py-4 text-sm text-mute">No changes yet.</p> : (
                <ul className="divide-y divide-line">{a.revisions.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3 text-sm"><Badge tone={r.status === "applied" ? "green" : r.status === "proposed" ? "gold" : "slate"}>{r.kind}</Badge><span className="flex-1 text-mute">{r.summary}</span><span className="text-xs text-mute">{fmtDateTime(r.createdAt)}</span></li>
                ))}</ul>
              )}
              {a.generatedBy && <p className="border-t border-line px-5 py-3 text-xs text-mute">Generated by {a.generatedBy.model} on {fmtDateTime(a.generatedBy.at)}{a.topic && <> from topic <Link href={`/seo/topics?status=ALL`} className="text-gold">“{a.topic.title}”</Link></>}.</p>}
            </Card>
          )}
        </div>
        <aside className="space-y-6">
          <Card title="To improve" bodyClass="p-4">
            {a.seoReport?.checks ? (
              <ul className="space-y-2 text-sm">
                {[...a.seoReport.checks.filter((c) => c.status !== "pass"), ...(a.qualityReport?.issues || []).filter((i) => i.severity === "fail" || i.severity === "warn")].slice(0, 8).map((c, i) => (
                  <li key={i} className="text-mute"><span className={c.status === "fail" || c.severity === "fail" ? "text-red-300" : "text-gold"}>●</span> {c.label ? `${c.label}: ` : ""}{c.fix || c.message}</li>
                ))}
                {a.seoReport.checks.every((c) => c.status === "pass") && <li className="text-emerald-300">All SEO checks pass.</li>}
              </ul>
            ) : <p className="text-sm text-mute">Run “Re-check SEO & links”.</p>}
          </Card>
          {a.rejectionReason && <Card title="Rejection reason"><p className="text-sm text-mute">{a.rejectionReason}</p></Card>}
          {a.image && <Card title="Cover"><img src={a.image} alt={a.imageAlt || ""} className="w-full rounded-lg" /><p className="mt-2 text-xs text-mute">{a.imageAlt || "No alt text"}</p></Card>}
        </aside>
      </div>
    </>
  );
}
