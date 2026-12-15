import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { PALETTE, TooltipBox } from "./theme";
import type { Any } from "../services/api";

export function Donut({ data, height = 280, colors = PALETTE, center }: { data: { name: string; value: number }[]; height?: number; colors?: string[]; center?: Any }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div style={{ height }} className="relative w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" paddingAngle={2} isAnimationActive={false} stroke="#fff" strokeWidth={2}>
            {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
          </Pie>
          <Tooltip content={<TooltipBox valueFmt={(v) => `${v.toLocaleString()} (${total ? ((v / total) * 100).toFixed(1) : 0}%)`} />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-8 text-center">{center}</div>}
    </div>
  );
}
