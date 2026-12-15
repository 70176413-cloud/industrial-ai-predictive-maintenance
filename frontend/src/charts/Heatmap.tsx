import type { Any } from "../services/api";

interface Props {
  rows: string[]; cols: string[]; values: number[][]; xTitle?: string; yTitle?: string;
  mode?: "sequential" | "diverging"; colorBy?: "global" | "row"; label?: (v: number, r: number, c: number) => string;
  sub?: (v: number, r: number, c: number) => string; cell?: number; min?: number; max?: number;
}

const lerp = (a: number[], b: number[], t: number) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const WHITE = [255, 255, 255], BLUE = [54, 120, 246], RED = [225, 75, 85];

export function Heatmap({ rows, cols, values, xTitle, yTitle, mode = "sequential", colorBy = "global", label, sub, cell = 62, min, max }: Props) {
  const flat = values.flat().filter((v) => typeof v === "number");
  const gmax = max ?? Math.max(...flat, 1e-9), gmin = min ?? Math.min(...flat, 0);
  const left = 140, top = 12, bottom = 110;
  const W = left + cols.length * cell + 16, H = top + rows.length * cell + bottom;
  const color = (v: number, r: number): { fill: string; dark: boolean } => {
    let rgb: number[], strength: number;
    if (mode === "diverging") {
      const t = Math.max(-1, Math.min(1, v));
      rgb = lerp(WHITE, t >= 0 ? BLUE : RED, Math.abs(t)); strength = Math.abs(t);
    } else {
      const denom = colorBy === "row" ? Math.max(...values[r], 1e-9) : gmax;
      const t = Math.max(0, Math.min(1, denom ? v / denom : 0));
      rgb = lerp(WHITE, BLUE, t * 0.95); strength = t;
    }
    return { fill: `rgb(${rgb.join(",")})`, dark: strength > 0.55 };
  };
  const txt = (v: number, r: number, c: number): string => label ? label(v, r, c) : Number.isInteger(v) ? String(v) : v.toFixed(2);
  return (
    <div className="w-full overflow-x-auto">
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", minWidth: Math.min(W, 420), maxWidth: W + 80 }} role="img" fontFamily="inherit">
        {rows.map((rl, r) => (
          <g key={r}>
            <text x={left - 10} y={top + r * cell + cell / 2 + 4} textAnchor="end" fontSize={12} fill="#18243A">{rl}</text>
            {cols.map((_, c) => {
              const v = values[r][c]; const { fill, dark } = color(v, r);
              return (
                <g key={c}>
                  <rect x={left + c * cell} y={top + r * cell} width={cell - 2} height={cell - 2} rx={8} fill={fill}>
                    <title>{`${yTitle ?? "Row"}: ${rl} | ${xTitle ?? "Column"}: ${cols[c]} | ${txt(v, r, c)}${sub ? " (" + sub(v, r, c) + ")" : ""}`}</title>
                  </rect>
                  <text x={left + c * cell + (cell - 2) / 2} y={top + r * cell + (cell - 2) / 2 + (sub ? -1 : 5)} textAnchor="middle" fontSize={cell < 50 ? 11 : 14} fontWeight={600} fill={dark ? "#fff" : "#18243A"}>{txt(v, r, c)}</text>
                  {sub && <text x={left + c * cell + (cell - 2) / 2} y={top + r * cell + (cell - 2) / 2 + 14} textAnchor="middle" fontSize={10} fill={dark ? "#E8F0FF" : "#46556B"}>{sub(v, r, c)}</text>}
                </g>
              );
            })}
          </g>
        ))}
        {cols.map((cl, c) => (
          <text key={c} transform={`translate(${left + c * cell + cell / 2},${top + rows.length * cell + 14}) rotate(-35)`} textAnchor="end" fontSize={12} fill="#18243A">{cl}</text>
        ))}
        {xTitle && <text x={left + (cols.length * cell) / 2} y={H - 6} textAnchor="middle" fontSize={12} fontWeight={700} fill="#18243A">{xTitle}</text>}
        {yTitle && <text transform={`translate(12,${top + (rows.length * cell) / 2}) rotate(-90)`} textAnchor="middle" fontSize={12} fontWeight={700} fill="#18243A">{yTitle}</text>}
      </svg>
    </div>
  );
}
export type { Any };
