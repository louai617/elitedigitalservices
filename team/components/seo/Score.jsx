/** A 0–100 score as a small ring. `null` shows as "—" (not measured). */
export function ScoreRing({ value, size = 44, label }) {
  const v = Number.isFinite(value) ? value : null;
  const color = v == null ? "#3a3a42" : v >= 80 ? "#34D399" : v >= 60 ? "#EAB877" : "#F87171";
  const r = (size - 6) / 2, c = 2 * Math.PI * r;
  return (
    <span className="inline-flex flex-col items-center gap-1" title={label ? `${label}: ${v ?? "not measured"}` : undefined}>
      <span className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#26262c" strokeWidth="4" />
          {v != null && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="4" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} strokeLinecap="round" />}
        </svg>
        <span className="absolute text-xs font-bold" style={{ color: v == null ? "#9a9aa3" : color }}>{v ?? "—"}</span>
      </span>
      {label && <span className="text-[10px] uppercase tracking-wider text-mute">{label}</span>}
    </span>
  );
}

export function ScorePill({ value }) {
  if (!Number.isFinite(value)) return <span className="text-xs text-mute">—</span>;
  const tone = value >= 80 ? "bg-emerald-400/10 text-emerald-300" : value >= 60 ? "bg-gold/10 text-gold" : "bg-red-400/10 text-red-300";
  return <span className={`inline-flex min-w-9 justify-center rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}>{value}</span>;
}
