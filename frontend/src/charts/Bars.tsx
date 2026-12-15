import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ErrorBar, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { C, TooltipBox, axisLabel, axisTick, fmt } from "./theme";
import type { Any } from "../services/api";

export interface BarSeries { key: string; name: string; color: string; errorKey?: string }
interface Props {
  data: Any[]; xKey: string; series: BarSeries[]; horizontal?: boolean; height?: number; xLabel?: string; yLabel?: string;
  valueFmt?: (v: number, name: string) => string; stacked?: boolean; domain?: [number | string, number | string];
  cellColor?: (row: Any) => string; legend?: boolean; angle?: number; yWidth?: number; scale?: "linear" | "log"; tickFmt?: (v: number) => string;
}

export function Bars({ data, xKey, series, horizontal, height = 320, xLabel, yLabel, valueFmt, stacked, domain, cellColor, legend = true, angle = 0, yWidth = 130, scale = "linear", tickFmt }: Props) {
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const toggle = (o: Any) => setHidden((s) => { const n = new Set(s); const k = String(o.dataKey); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const valueAxis = { type: "number" as const, tick: axisTick, domain: domain ?? [0, "auto"], scale, allowDataOverflow: scale === "log", tickFormatter: tickFmt ?? ((v: number) => fmt(v, 2).replace(/\.00$/, "")) };
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 8, right: 16, bottom: angle ? 56 : 24, left: horizontal ? 8 : 8 }}>
          <CartesianGrid stroke={C.grid} strokeDasharray="3 3" horizontal={!horizontal} vertical={!!horizontal} />
          {horizontal ? (
            <>
              <XAxis {...valueAxis} label={xLabel ? axisLabel(xLabel, { position: "insideBottom", offset: -12 }) : undefined} />
              <YAxis type="category" dataKey={xKey} tick={axisTick} width={yWidth} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tick={{ ...axisTick, textAnchor: angle ? "end" : "middle" }} angle={angle ? -angle : 0} interval={0} height={angle ? 70 : 30}
                label={xLabel ? axisLabel(xLabel, { position: "insideBottom", offset: angle ? -6 : -14 }) : undefined} />
              <YAxis {...valueAxis} width={56} label={yLabel ? axisLabel(yLabel, { angle: -90, position: "insideLeft", offset: 4, style: { textAnchor: "middle" } }) : undefined} />
            </>
          )}
          <Tooltip content={<TooltipBox valueFmt={valueFmt} />} cursor={{ fill: "#3678F614" }} />
          {legend && series.length > 1 && <Legend onClick={toggle} wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />}
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} hide={hidden.has(s.key)} stackId={stacked ? "a" : undefined} radius={stacked ? 0 : horizontal ? [0, 6, 6, 0] : [6, 6, 0, 0]} isAnimationActive={false}>
              {cellColor && series.length === 1 && data.map((d, i) => <Cell key={i} fill={cellColor(d)} />)}
              {s.errorKey && <ErrorBar dataKey={s.errorKey} width={5} stroke={C.text} strokeWidth={1.5} />}
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
