import { CheckCircle2, AlertTriangle, XCircle, Info } from "lucide-react";

const ICON = { pass: CheckCircle2, warn: AlertTriangle, fail: XCircle, info: Info };
const TONE = { pass: "text-emerald-300", warn: "text-gold", fail: "text-red-300", info: "text-sky-300" };

/** The explainable SEO report: every check, its points, and what to fix. */
export function SeoChecks({ report }) {
  if (!report?.checks) return <p className="text-sm text-mute">Not analysed yet.</p>;
  const sorted = [...report.checks].sort((a, b) => ({ fail: 0, warn: 1, pass: 2 })[a.status] - ({ fail: 0, warn: 1, pass: 2 })[b.status]);
  return (
    <ul className="space-y-2.5">
      {sorted.map((c) => {
        const Icon = ICON[c.status];
        return (
          <li key={c.id} className="flex gap-2.5 text-sm">
            <Icon size={16} className={`mt-0.5 shrink-0 ${TONE[c.status]}`} />
            <div className="min-w-0 flex-1">
              <p className="flex justify-between gap-2"><span className="font-medium">{c.label}</span>{c.max > 0 && <span className="shrink-0 text-xs text-mute">{c.points}/{c.max}</span>}</p>
              <p className="text-xs text-mute">{c.message}</p>
              {c.fix && <p className="mt-0.5 text-xs text-gold/90">→ {c.fix}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function QualityIssues({ report }) {
  if (!report) return <p className="text-sm text-mute">Not analysed yet.</p>;
  const r = report.review;
  return (
    <div className="space-y-4">
      {r && (
        <div className="grid grid-cols-4 gap-2 text-center">
          {[["Intent", r.intentAlignment], ["Useful", r.usefulness], ["Original", r.originality], ["Clarity", r.clarity]].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-white/[0.03] py-2"><p className="text-lg font-bold">{v}<span className="text-xs text-mute">/10</span></p><p className="text-[10px] uppercase tracking-wider text-mute">{k}</p></div>
          ))}
        </div>
      )}
      {r && <p className="text-[11px] text-mute">Scores above are an AI editor's judgement, not a measurement.</p>}
      {report.issues?.length ? (
        <ul className="space-y-2">
          {report.issues.map((i, n) => {
            const Icon = ICON[i.severity] || Info;
            return (
              <li key={n} className="flex gap-2.5 text-sm">
                <Icon size={16} className={`mt-0.5 shrink-0 ${TONE[i.severity] || TONE.info}`} />
                <div><p className="text-mute">{i.message}</p>{i.fix && <p className="text-xs text-gold/90">→ {i.fix}</p>}</div>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-emerald-300">No quality issues found.</p>}
    </div>
  );
}
