import { useMemo, useState } from "react";
import { CartesianGrid, Legend, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { C, axisLabel, axisTick, fmt } from "./theme";
import type { Any } from "../services/api";

export interface Pt { x: number; y: number; [k: string]: Any }
export interface ScatterSeries {
  name: string; color: string; data: Pt[]; size?: number; line?: boolean; dashed?: boolean; hideDots?: boolean; strokeWidth?: number;
}
interface Props {
  series: ScatterSeries[]; xLabel: string; yLabel: string; height?: number; extra?: (p: Pt) => string[];
  xDomain?: [number, number]; yDomain?: [number, number]; xFmt?: (v: number) => string; yFmt?: (v: number) => string;
}

function bounds(series: ScatterSeries[], k: "x" | "y"): [number, number] {
  let lo = Infinity, hi = -Infinity;
  for (const s of series) for (const p of s.data) { if (p[k] < lo) lo = p[k]; if (p[k] > hi) hi = p[k]; }
  if (!isFinite(lo)) return [0, 1];
  const pad = (hi - lo || 1) * 0.04;
  return [lo - pad, hi + pad];
}

export function ZoomScatter({ series, xLabel, yLabel, height = 380, extra, xDomain, yDomain, xFmt, yFmt }: Props) {
  const base = useMemo(() => ({ x: xDomain ?? bounds(series, "x"), y: yDomain ?? bounds(series, "y") }), [series, xDomain, yDomain]);
  const [view, setView] = useState<{ x: [number, number]; y: [number, number] } | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const v = view ?? base;
  const zoom = (f: number) => {
    const m = (d: [number, number], b: [number, number]): [number, number] => {
      const c = (d[0] + d[1]) / 2, half = ((d[1] - d[0]) / 2) * f;
      return [Math.max(b[0], c - half), Math.min(b[1], c + half)];
    };
    setView({ x: m(v.x, base.x), y: m(v.y, base.y) });
  };
  const pan = (dx: number, dy: number) => {
    const sx = (v.x[1] - v.x[0]) * 0.25 * dx, sy = (v.y[1] - v.y[0]) * 0.25 * dy;
    setView({ x: [v.x[0] + sx, v.x[1] + sx], y: [v.y[0] + sy, v.y[1] + sy] });
  };
  const toggle = (o: Any) => setHidden((s) => { const n = new Set(s); n.has(o.value) ? n.delete(o.value) : n.add(o.value); return n; });
  const btn = "rounded-lg border border-slate-300 bg-white p-1.5 text-ink hover:bg-slate-50";
  const Tip = ({ active, payload }: Any) => {
    if (!active || !payload?.length) return null;
    const p: Pt = payload[0].payload;
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
        <div className="mb-1 font-semibold" style={{ color: payload[0].color || payload[0].fill }}>{payload[0].name}</div>
        <div>{xLabel}: <b>{fmt(p.x, 2)}</b></div><div>{yLabel}: <b>{fmt(p.y, 2)}</b></div>
        {extra?.(p).map((t, i) => <div key={i}>{t}</div>)}
      </div>
    );
  };
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-end gap-1.5" aria-label="Chart zoom and pan controls">
        <span className="mr-1 text-xs text-muted">Zoom / pan</span>
        <button className={btn} onClick={() => zoom(0.65)} title="Zoom in" aria-label="Zoom in"><ZoomIn size={15} /></button>
        <button className={btn} onClick={() => zoom(1 / 0.65)} title="Zoom out" aria-label="Zoom out"><ZoomOut size={15} /></button>
        <button className={btn} onClick={() => pan(-1, 0)} title="Pan left" aria-label="Pan left"><ArrowLeft size={15} /></button>
        <button className={btn} onClick={() => pan(1, 0)} title="Pan right" aria-label="Pan right"><ArrowRight size={15} /></button>
        <button className={btn} onClick={() => pan(0, 1)} title="Pan up" aria-label="Pan up"><ArrowUp size={15} /></button>
        <button className={btn} onClick={() => pan(0, -1)} title="Pan down" aria-label="Pan down"><ArrowDown size={15} /></button>
        <button className={btn} onClick={() => setView(null)} title="Reset view" aria-label="Reset view"><RotateCcw size={15} /></button>
      </div>
      <div style={{ height }} className="w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 20, bottom: 28, left: 8 }}>
            <CartesianGrid stroke={C.grid} strokeDasharray="3 3" />
            <XAxis type="number" dataKey="x" name={xLabel} domain={v.x} allowDataOverflow tick={axisTick} tickFormatter={xFmt ?? ((t: number) => fmt(t, 1).replace(/\.0$/, ""))}
              label={axisLabel(xLabel, { position: "insideBottom", offset: -16 })} />
            <YAxis type="number" dataKey="y" name={yLabel} domain={v.y} allowDataOverflow tick={axisTick} width={58} tickFormatter={yFmt ?? ((t: number) => fmt(t, 1).replace(/\.0$/, ""))}
              label={axisLabel(yLabel, { angle: -90, position: "insideLeft", offset: 6, style: { textAnchor: "middle" } })} />
            <Tooltip content={<Tip />} cursor={{ strokeDasharray: "3 3" }} />
            <Legend onClick={toggle} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
            {series.map((s) => (
              <Scatter key={s.name} name={s.name} data={s.data} fill={s.color} stroke={s.color} fillOpacity={s.line ? 1 : 0.55} hide={hidden.has(s.name)}
                isAnimationActive={false} line={s.line ? { stroke: s.color, strokeWidth: s.strokeWidth ?? 2, strokeDasharray: s.dashed ? "6 5" : undefined } : false}
                shape={s.hideDots ? (() => <g />) : undefined} legendType={s.line && s.hideDots ? "plainline" : "circle"}>
                <ZAxis range={[s.size ?? 22, s.size ?? 22]} />
              </Scatter>
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
