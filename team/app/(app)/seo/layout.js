import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import SeoNav from "@/components/seo/SeoNav";

export const metadata = { title: { default: "SEO engine", template: "%s · SEO · EMS Team" } };

export default async function SeoLayout({ children }) {
  const me = await requireUser();
  if (!can(me, "manageSeo")) redirect("/");
  const [pending, failed, refresh] = await Promise.all([
    db.insightArticle.count({ where: { status: "AWAITING_APPROVAL" } }),
    db.automationJob.count({ where: { status: "failed", createdAt: { gte: new Date(Date.now() - 7 * 864e5) } } }),
    db.articleRevision.count({ where: { kind: "refresh", status: "proposed" } }),
  ]);
  return (
    <>
      <div className="mb-2">
        <p className="text-xs uppercase tracking-[0.2em] text-gold">Insights</p>
        <h1 className="mt-1 text-2xl font-bold sm:text-3xl">SEO & content engine</h1>
      </div>
      <SeoNav counts={{ "/seo/articles": pending, "/seo/jobs": failed, "/seo/refresh": refresh }} />
      {children}
    </>
  );
}
