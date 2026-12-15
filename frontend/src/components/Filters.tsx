import { RotateCcw } from "lucide-react";
import type { Filters } from "../services/api";
import { emptyFilters } from "../services/api";
import { FEATURES } from "../utils";

function Range({ label, unit, full, value, onChange }: { label: string; unit: string; full: [number, number]; value?: [number, number]; onChange: (v: [number, number]) => void }) {
  const v = value ?? full; const step = (full[1] - full[0]) / 200;
  return (
    <div>
      <div className="label">{label} <span className="normal-case text-ink">{v[0].toFixed(1)} – {v[1].toFixed(1)} {unit}</span></div>
      <div className="space-y-1">
        <input aria-label={`${label} minimum`} type="range" className="w-full accent-brand" min={full[0]} max={full[1]} step={step} value={v[0]} onChange={(e) => onChange([Math.min(+e.target.value, v[1]), v[1]])} />
        <input aria-label={`${label} maximum`} type="range" className="w-full accent-brand" min={full[0]} max={full[1]} step={step} value={v[1]} onChange={(e) => onChange([v[0], Math.max(+e.target.value, v[0])])} />
      </div>
    </div>
  );
}

export function FilterPanel({ filters, setFilters, ranges, keys = ["air", "torque", "wear"] }: { filters: Filters; setFilters: (f: Filters) => void; ranges?: Record<string, [number, number]>; keys?: string[] }) {
  const toggle = (t: string) => setFilters({ ...filters, types: filters.types.includes(t) ? filters.types.filter((x) => x !== t) : [...filters.types, t] });
  const active = filters.types.length > 0 || filters.failure !== "" || Object.keys(filters.ranges).length > 0;
  return (
    <div className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold text-navy-900">Interactive filters</h3>
        <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setFilters(emptyFilters)} disabled={!active}><RotateCcw size={13} /> Reset</button>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <div className="label">Machine type</div>
          <div className="flex gap-2">{["L", "M", "H"].map((t) => (
            <label key={t} className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-semibold ${filters.types.includes(t) ? "border-brand bg-blue-50 text-brand" : "border-slate-300 text-ink"}`}>
              <input type="checkbox" className="sr-only" checked={filters.types.includes(t)} onChange={() => toggle(t)} />{t}</label>))}</div>
          <p className="mt-1 text-[11px] text-muted">None selected = all types</p>
        </div>
        <div>
          <div className="label">Failure status</div>
          <select className="input" value={filters.failure} onChange={(e) => setFilters({ ...filters, failure: e.target.value as Filters["failure"] })}>
            <option value="">All records</option><option value="0">No failure only</option><option value="1">Failures only</option>
          </select>
        </div>
        {ranges && keys.map((k) => (
          <Range key={k} label={FEATURES[k].short} unit={FEATURES[k].unit} full={ranges[k]} value={filters.ranges[k as keyof Filters["ranges"]]}
            onChange={(v) => setFilters({ ...filters, ranges: { ...filters.ranges, [k]: v } })} />))}
      </div>
    </div>
  );
}
