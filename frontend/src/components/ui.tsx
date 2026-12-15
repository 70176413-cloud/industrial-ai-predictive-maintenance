import { ReactNode, useMemo, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Info, Loader2, RefreshCw } from "lucide-react";
import type { Any } from "../services/api";
import type { ApiError } from "../services/api";

const KIND: Record<string, { label: string; cls: string }> = {
  test: { label: "Test-set result", cls: "bg-blue-50 text-blue-800 ring-blue-200" },
  cv: { label: "Cross-validation (training data)", cls: "bg-violet-50 text-violet-800 ring-violet-200" },
  train: { label: "Training result", cls: "bg-slate-100 text-slate-800 ring-slate-300" },
  eda: { label: "Exploratory data analysis", cls: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  live: { label: "Live prediction", cls: "bg-cyan-50 text-cyan-900 ring-cyan-200" },
  derived: { label: "Derived from notebook models", cls: "bg-amber-50 text-amber-900 ring-amber-200" },
  notebook: { label: "Notebook result", cls: "bg-indigo-50 text-indigo-800 ring-indigo-200" },
  mixed: { label: "Train / CV / Test compared", cls: "bg-slate-100 text-slate-800 ring-slate-300" },
};
export function Badge({ kind }: { kind: keyof typeof KIND }) {
  const k = KIND[kind];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${k.cls}`}>{k.label}</span>;
}

export function PageHeader({ title, subtitle, icon }: { title: string; subtitle: string; icon?: ReactNode }) {
  return (
    <div className="mb-6 flex items-start gap-4">
      {icon && <div className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-cyan text-white shadow-md">{icon}</div>}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">{title}</h1>
        <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted">{subtitle}</p>
      </div>
    </div>
  );
}

export function MetricCard({ label, value, sub, icon, tone = "brand", hint }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; tone?: "brand" | "ok" | "bad" | "warn" | "cyan"; hint?: string }) {
  const tones = { brand: "from-brand/10 text-brand", ok: "from-ok/10 text-ok", bad: "from-bad/10 text-bad", warn: "from-warn/10 text-warn", cyan: "from-cyan/15 text-cyan" };
  return (
    <div className="card relative overflow-hidden p-4" title={hint}>
      <div className={`absolute inset-0 bg-gradient-to-br ${tones[tone].split(" ")[0]} to-transparent`} />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</div>
          <div className="mt-1 truncate text-2xl font-bold text-navy-900" title={typeof value === "string" ? value : undefined}>{value}</div>
          {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
        </div>
        {icon && <div className={`rounded-xl bg-white/80 p-2 ${tones[tone].split(" ")[1]}`}>{icon}</div>}
      </div>
    </div>
  );
}

export function Loading({ label = "Loading data from the backend…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-muted" role="status">
      <Loader2 className="animate-spin text-brand" size={22} /> <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: ApiError | Error; onRetry?: () => void }) {
  const nb = (error as ApiError).notebookError;
  return (
    <div className="card border-red-200 bg-red-50/60 p-5" role="alert">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 shrink-0 text-bad" size={20} />
        <div className="text-sm text-ink">
          <div className="font-semibold text-red-800">Something went wrong</div>
          <p className="mt-1">{error.message}</p>
          {nb && (
            <p className="mt-2 rounded-lg bg-white p-3 text-xs">
              Notebook execution failed at cell <b>#{nb.cell_index}</b> — <b>{nb.error}</b>: {nb.message}
            </p>
          )}
          {onRetry && <button className="btn-ghost mt-3" onClick={onRetry}><RefreshCw size={14} /> Try again</button>}
        </div>
      </div>
    </div>
  );
}

export function Note({ tone = "info", children, title }: { tone?: "info" | "warn" | "ok"; children: ReactNode; title?: string }) {
  const t = { info: "border-blue-200 bg-blue-50 text-blue-950", warn: "border-amber-300 bg-amber-50 text-amber-950", ok: "border-emerald-200 bg-emerald-50 text-emerald-950" }[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 text-sm leading-relaxed ${t}`}>
      <Info size={18} className="mt-0.5 shrink-0" />
      <div>{title && <div className="font-semibold">{title}</div>}{children}</div>
    </div>
  );
}

export function Hint({ text }: { text: string }) {
  return <span title={text} className="ml-1 inline-flex cursor-help align-middle text-muted"><Info size={13} /></span>;
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label?: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${value === o.value ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"}`}>{o.label}</button>
      ))}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, hint }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}{hint && <Hint text={hint} />}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function NumberField({ label, unit, value, onChange, step = "any", hint, min, max }: { label: string; unit?: string; value: string; onChange: (v: string) => void; step?: string; hint?: string; min?: number; max?: number }) {
  return (
    <label className="block">
      <span className="label">{label}{unit && <span className="ml-1 normal-case text-muted">[{unit}]</span>}{hint && <Hint text={hint} />}</span>
      <input className="input" type="number" inputMode="decimal" step={step} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

interface Col { key: string; label: string; fmt?: (v: Any, row: Any) => ReactNode; hint?: string; align?: "right" }
export function SortTable({ columns, rows, defaultSort, desc = true, rowKey, highlight }: { columns: Col[]; rows: Any[]; defaultSort?: string; desc?: boolean; rowKey: string; highlight?: (r: Any) => boolean }) {
  const [sort, setSort] = useState(defaultSort ?? columns[0].key);
  const [d, setD] = useState(desc);
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const x = a[sort], y = b[sort];
    const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return d ? -r : r;
  }), [rows, sort, d]);
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200">
      <table className="min-w-full divide-y divide-slate-200">
        <thead>
          <tr>{columns.map((c) => (
            <th key={c.key} className="th cursor-pointer select-none" title={c.hint ?? "Click to sort"} onClick={() => { if (sort === c.key) setD(!d); else { setSort(c.key); setD(true); } }} aria-sort={sort === c.key ? (d ? "descending" : "ascending") : "none"}>
              <span className="inline-flex items-center gap-1">{c.label}{sort === c.key && (d ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}</span>
            </th>))}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {sorted.map((r) => (
            <tr key={r[rowKey]} className={highlight?.(r) ? "bg-blue-50/70" : "hover:bg-slate-50"}>
              {columns.map((c) => <td key={c.key} className="td">{c.fmt ? c.fmt(r[c.key], r) : String(r[c.key])}</td>)}
            </tr>))}
        </tbody>
      </table>
    </div>
  );
}
