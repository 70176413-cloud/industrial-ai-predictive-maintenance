export const C = {
  brand: "#3678F6", cyan: "#32C5E9", navy: "#101B35", navy2: "#172B4D", ok: "#16A36A", warn: "#E9A23B", bad: "#E14B55",
  violet: "#7C5CE0", slate: "#8EA0BA", grid: "#E3E9F2", text: "#18243A", muted: "#5B6A80",
};
export const PALETTE = [C.brand, C.cyan, C.ok, C.warn, C.bad, C.violet, C.navy2, C.slate];
export const CLUSTER_COLORS = [C.brand, C.warn, C.ok, C.violet, C.cyan];
export const axisTick = { fill: "#46556B", fontSize: 12 };
export const axisLabel = (value: string, extra: Record<string, unknown> = {}) => ({ value, fill: "#18243A", fontSize: 12, fontWeight: 600, ...extra });

export const fmt = (v: unknown, d = 3): string =>
  typeof v === "number" && isFinite(v) ? (Math.abs(v) >= 1000 ? v.toLocaleString(undefined, { maximumFractionDigits: 0 }) : v.toFixed(d)) : "–";
export const pct = (v: unknown, d = 1): string => (typeof v === "number" && isFinite(v) ? `${(v * 100).toFixed(d)}%` : "–");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type TP = { active?: boolean; payload?: any[]; label?: any };
export function TooltipBox({ active, payload, label, valueFmt, labelPrefix }: TP & { valueFmt?: (v: number, name: string) => string; labelPrefix?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {label !== undefined && label !== "" && <div className="mb-1 font-semibold text-ink">{labelPrefix}{String(label)}</div>}
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-ink">
          <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color || p.fill || p.stroke }} />
          <span>{p.name}:</span>
          <b>{typeof p.value === "number" ? (valueFmt ? valueFmt(p.value, p.name) : fmt(p.value)) : String(p.value)}</b>
        </div>
      ))}
    </div>
  );
}
