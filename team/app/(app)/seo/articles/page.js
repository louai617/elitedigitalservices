import Link from "next/link";
import { FileText } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDateTime, fmtShort } from "@/lib/format";
import { Badge, Empty } from "@/components/ui";
import { ScorePill } from "@/components/seo/Score";
import { ARTICLE_STATUS } from "@/lib/seo/labels";

export const metadata = { title: "Articles" };


export default async function ArticlesPage({ searchParams }) {
  const sp = await searchParams;
  const status = sp.status || "ALL";
  const [articles, counts] = await Promise.all([
    db.insightArticle.findMany({
      where: { ...(status !== "ALL" ? { status } : { status: { not: "ARCHIVED" } }), ...(sp.lang && { language: sp.lang }), ...(sp.q && { OR: [{ title: { contains: sp.q, mode: "insensitive" } }, { primaryKeyword: { contains: sp.q, mode: "insensitive" } }] }) },
      orderBy: [{ updatedAt: "desc" }], take: 100,
      select: { id: true, title: true, slug: true, language: true, status: true, seoScore: true, qualityScore: true, publishedAt: true, scheduledFor: true, updatedAt: true, wordCount: true, primaryKeyword: true, category: { select: { name: true } } },
    }),
    db.insightArticle.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (s) => counts.find((c) => c.status === s)?._count || 0;
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {["ALL", "AWAITING_APPROVAL", "DRAFT", "SCHEDULED", "PUBLISHED", "REJECTED", "ARCHIVED"].map((s) => (
            <Link key={s} href={`/seo/articles?status=${s}`} className={`rounded-full border px-3 py-1 text-xs ${status === s ? "border-gold bg-gold/10 text-gold" : "border-line text-mute hover:text-bone"}`}>
              {s === "ALL" ? "All" : ARTICLE_STATUS[s][0]}{s !== "ALL" && ` · ${count(s)}`}
            </Link>
          ))}
        </div>
        <form action="/seo/articles" className="flex gap-2">
          <input type="hidden" name="status" value={status} />
          <input name="q" defaultValue={sp.q || ""} placeholder="Search title or keyword" className="input w-56 py-1.5 text-sm" />
          <select name="lang" defaultValue={sp.lang || ""} className="input w-auto py-1.5 text-sm"><option value="">All</option><option value="en">EN</option><option value="ar">AR</option></select>
          <button className="btn btn-ghost btn-sm">Search</button>
        </form>
      </div>
      {articles.length === 0 ? (
        <div className="card"><Empty icon={FileText} title="No articles here">Generate one from a topic, or run today's cycle from the overview.</Empty></div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-xs text-mute"><tr className="border-b border-line"><th className="px-5 py-2.5 text-left font-medium">Article</th><th className="px-2 font-medium">SEO</th><th className="px-2 font-medium">Quality</th><th className="px-3 text-left font-medium">Status</th><th className="px-5 text-right font-medium">Date</th></tr></thead>
            <tbody>
              {articles.map((a) => (
                <tr key={a.id} className="border-b border-line/60 last:border-0 hover:bg-white/[0.02]">
                  <td className="max-w-0 px-5 py-3">
                    <Link href={`/seo/articles/${a.id}`} className="block truncate font-medium hover:text-gold" dir={a.language === "ar" ? "rtl" : "ltr"}>{a.title}</Link>
                    <p className="truncate text-xs text-mute">{a.language.toUpperCase()} · {a.category?.name || "No category"} · {a.primaryKeyword} · {a.wordCount} words</p>
                  </td>
                  <td className="px-2 text-center"><ScorePill value={a.seoScore} /></td>
                  <td className="px-2 text-center"><ScorePill value={a.qualityScore} /></td>
                  <td className="px-3"><Badge tone={ARTICLE_STATUS[a.status][1]}>{ARTICLE_STATUS[a.status][0]}</Badge></td>
                  <td className="whitespace-nowrap px-5 text-right text-xs text-mute">{a.status === "PUBLISHED" ? fmtShort(a.publishedAt) : a.status === "SCHEDULED" ? fmtDateTime(a.scheduledFor) : fmtShort(a.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
