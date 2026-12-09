import Link from "next/link";
import { db } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { JOB_TONE } from "@/lib/seo/labels";
import { Badge, Card } from "@/components/ui";
import { SubmitButton } from "@/components/client-ui";
import { cancelJob, retryJob } from "../actions";

export const metadata = { title: "Automation log" };
const LEVEL = { info: "text-mute", warn: "text-gold", error: "text-red-300" };

export default async function JobsPage({ searchParams }) {
  const sp = await searchParams;
  const jobs = await db.automationJob.findMany({ where: sp.status ? { status: sp.status } : {}, orderBy: { createdAt: "desc" }, take: 60 });
  const focusId = sp.id || jobs[0]?.id;
  const logs = focusId ? await db.automationLog.findMany({ where: { jobId: focusId }, orderBy: { createdAt: "asc" }, take: 300 }) : [];
  const general = await db.automationLog.findMany({ where: { jobId: null }, orderBy: { createdAt: "desc" }, take: 10 });
  const focus = jobs.find((j) => j.id === focusId);
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2">
        {["", "running", "waiting", "queued", "failed", "succeeded"].map((s) => <Link key={s} href={`/seo/jobs${s ? `?status=${s}` : ""}`} className={`rounded-full border px-3 py-1 text-xs ${(sp.status || "") === s ? "border-gold bg-gold/10 text-gold" : "border-line text-mute"}`}>{s || "All"}</Link>)}
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card title="Jobs" bodyClass="">
          {jobs.length === 0 ? <p className="px-5 py-5 text-sm text-mute">Nothing has run yet.</p> : (
            <ul className="divide-y divide-line">{jobs.map((j) => (
              <li key={j.id}><Link href={`/seo/jobs?${new URLSearchParams({ ...(sp.status && { status: sp.status }), id: j.id })}`} className={`flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-white/[0.02] ${j.id === focusId ? "bg-gold/5" : ""}`}>
                <Badge tone={JOB_TONE[j.status]}>{j.status}</Badge>
                <span className="min-w-0 flex-1 truncate">{j.type.replace("_", " ")}{j.step && j.status !== "succeeded" ? ` · ${j.step}` : ""}</span>
                <span className="shrink-0 text-xs text-mute">{fmtDateTime(j.createdAt)}</span>
              </Link></li>
            ))}</ul>
          )}
        </Card>
        <div className="space-y-6">
          {focus && (
            <Card title={`${focus.type.replace("_", " ")} · ${focus.runKey}`} action={
              <div className="flex gap-2">
                {["failed", "cancelled", "waiting"].includes(focus.status) && <form action={retryJob}><input type="hidden" name="id" value={focus.id} /><SubmitButton className="btn btn-ghost btn-sm">{focus.status === "waiting" ? "Run now" : "Retry"}</SubmitButton></form>}
                {["queued", "waiting"].includes(focus.status) && <form action={cancelJob}><input type="hidden" name="id" value={focus.id} /><button className="btn btn-ghost btn-sm">Cancel</button></form>}
              </div>
            }>
              <dl className="mb-4 grid grid-cols-2 gap-2 text-xs text-mute">
                <div>Status: <span className="text-bone">{focus.status}</span></div><div>Attempts: <span className="text-bone">{focus.attempts}/{focus.maxAttempts}</span></div>
                <div>Started: <span className="text-bone">{focus.startedAt ? fmtDateTime(focus.startedAt) : "—"}</span></div><div>{focus.status === "waiting" ? "Retries" : "Finished"}: <span className="text-bone">{focus.status === "waiting" ? fmtDateTime(focus.nextRunAt) : focus.finishedAt ? fmtDateTime(focus.finishedAt) : "—"}</span></div>
              </dl>
              {focus.error && <p className="mb-4 rounded-lg border border-red-400/30 bg-red-400/10 px-3 py-2 text-sm text-red-200">{focus.error}</p>}
              {focus.result?.articleId && <Link href={`/seo/articles/${focus.result.articleId}`} className="mb-4 inline-block text-sm text-gold hover:underline">Open the article →</Link>}
              <ol className="max-h-[480px] space-y-1 overflow-y-auto font-mono text-xs scroll-thin">
                {logs.map((l) => <li key={l.id} className={LEVEL[l.level]}><span className="text-mute/60">{l.createdAt.toISOString().slice(11, 19)}</span> {l.message}</li>)}
                {logs.length === 0 && <li className="text-mute">No log lines.</li>}
              </ol>
            </Card>
          )}
          {general.length > 0 && <Card title="Other events"><ul className="space-y-1 font-mono text-xs">{general.map((l) => <li key={l.id} className={LEVEL[l.level]}><span className="text-mute/60">{fmtDateTime(l.createdAt)}</span> {l.message}</li>)}</ul></Card>}
        </div>
      </div>
    </>
  );
}
