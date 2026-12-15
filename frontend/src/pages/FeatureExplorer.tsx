import { useState } from "react";
import { ScatterChart } from "lucide-react";
import { api, emptyFilters, filterQuery, Filters } from "../services/api";
import type { Any } from "../services/api";
import { useApi, useDebounced } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { FilterPanel } from "../components/Filters";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, SelectField } from "../components/ui";
import { Bars } from "../charts/Bars";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, fmt } from "../charts/theme";
import { FEATURES, strengthWord } from "../utils";

const NUM = Object.values(FEATURES).map((f) => ({ value: f.col, label: f.col }));
const PRESETS = [["Torque vs rotational speed", "Rotational speed [rpm]", "Torque [Nm]"], ["Tool wear vs torque", "Tool wear [min]", "Torque [Nm]"], ["Air vs process temperature", "Air temperature [K]", "Process temperature [K]"], ["Rotational speed vs machine failure", "Rotational speed [rpm]", "Machine failure"]];

export default function FeatureExplorer() {
  const [x, setX] = useState("Rotational speed [rpm]"), [y, setY] = useState("Torque [Nm]");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const df = useDebounced(filters, 300);
  const ov = useApi(() => api.overview(""), []);
  const ranges = ov.data?.ranges;
  const q = `x=${encodeURIComponent(x)}&y=${encodeURIComponent(y)}&${filterQuery(df, ranges)}`;
  const r = useApi(() => api.relationship(q), [q]);
  if (r.error && !r.data) return <ErrorBox error={r.error} onRetry={r.reload} />;
  const d = r.data;
  const yIsTarget = y === "Machine failure";
  const sx = x.replace(/ \[.*/, ""), sy = y.replace(/ \[.*/, "");
  return (
    <div className="space-y-6">
      <PageHeader icon={<ScatterChart size={22} />} title="Feature Relationship Explorer" subtitle="Choose any two numerical features (or the failure label as Y) and see how they relate in the actual dataset. All statistics are computed live by the backend on the filtered records." />
      <div className="card p-5">
        <div className="grid gap-4 md:grid-cols-2"><SelectField label="X feature" value={x} onChange={setX} options={NUM} /><SelectField label="Y feature" value={y} onChange={setY} options={[...NUM, { value: "Machine failure", label: "Machine failure (0 / 1)" }]} /></div>
        <div className="mt-3 flex flex-wrap gap-2">{PRESETS.map(([l, px, py]) => <button key={l} className="btn-ghost px-3 py-1.5 text-xs" onClick={() => { setX(px); setY(py); }}>{l}</button>)}</div>
      </div>
      <FilterPanel filters={filters} setFilters={setFilters} ranges={ranges} keys={["air", "process", "rpm", "torque", "wear"].filter((k) => FEATURES[k].col !== x && FEATURES[k].col !== y).slice(0, 3)} />
      {!d ? <Loading /> : d.insufficient ? <Note tone="warn" title="Not enough data">Fewer than 3 records (or no variation) match the current filters.</Note> : (<>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Records" value={d.n.toLocaleString()} /><MetricCard label="Pearson r" value={fmt(d.pearson, 3)} sub={`${strengthWord(d.pearson)} ${d.pearson >= 0 ? "positive" : "negative"} · p ${d.pearson_p < 0.001 ? "< 0.001" : "= " + d.pearson_p.toFixed(3)}`} tone="cyan" />
          <MetricCard label="Spearman ρ" value={fmt(d.spearman, 3)} sub="rank-based, robust to curves" /><MetricCard label="Linear slope" value={fmt(d.trend.slope, 4)} sub={`${sy} per unit of ${sx}`} tone="warn" />
        </div>
        {!yIsTarget && (
          <ChartCard title={`${sy} vs ${sx}`} kind="eda" fileName={`relationship_${sx}_${sy}`} csv={d.points} subtitle={`${d.points_note}. Red = failure records.`}
            explain={{ represents: `Each dot is one machine record: its ${sx} and its ${sy}.`, axes: `X: ${x}. Y: ${y}.`, patterns: `Pearson r = ${d.pearson.toFixed(3)} (${strengthWord(d.pearson)} linear relationship); Spearman ρ = ${d.spearman.toFixed(3)}${Math.abs(d.spearman) - Math.abs(d.pearson) > 0.05 ? ", higher than r, which suggests a curved relationship" : ""}.`, meaning: d.trend.appropriate ? `On average ${sy} changes by ${d.trend.slope.toFixed(4)} per unit of ${sx}; failures sit in the regions highlighted in red.` : "The relationship is too weak or the sample too small for a trend line to be meaningful.", limits: "Correlation is not causation. A straight trend line can mislead if the true relationship is curved or if records form clusters." + (d.trend.appropriate ? "" : " No trend line is drawn."),
              insight: `${sx} explains about ${(d.pearson ** 2 * 100).toFixed(0)}% of the variation in ${sy} linearly (r² = ${(d.pearson ** 2).toFixed(2)}).`, concept: "Pearson r measures straight-line association; Spearman ρ measures monotonic association.", howToRead: "Dots forming a tight line = strong relationship; a blob = none. Zoom to explore.", why: "Understanding feature relationships guides sensor selection and model choice.", technical: "scipy.stats.pearsonr / spearmanr; np.polyfit(deg 1); trend drawn only if n ≥ 30 and p < 0.05." }}>
            <ZoomScatter height={420} xLabel={x} yLabel={y} extra={(p) => [`Type: ${p.Type}`]}
              series={[{ name: "No failure", color: C.slate, size: 14, data: d.points.filter((p: Any) => p["Machine failure"] === 0) }, { name: "Failure", color: C.bad, size: 28, data: d.points.filter((p: Any) => p["Machine failure"] === 1) },
                ...(d.trend.appropriate ? [{ name: "Linear trend", color: C.navy, line: true, hideDots: true, strokeWidth: 3, data: d.trend.x.map((a: number, i: number) => ({ x: a, y: d.trend.y[i] })) }] : [])]} />
          </ChartCard>)}
        <ChartCard title={yIsTarget ? `Failure rate by ${sx} bin` : `Average ${sy} by ${sx} bin`} kind="eda" fileName="binned_trend" csv={d.binned} subtitle="Records split into up to 12 equal-count bins of the X feature."
          explain={{ represents: yIsTarget ? `The share of machines that failed within each range of ${sx}.` : `The mean ${sy} inside each range of ${sx}, and the failure rate per bin.`, axes: `X: mean ${sx} in the bin. Y: ${yIsTarget ? "failure rate" : "mean " + sy}.`, patterns: d.binned.length ? `Failure rate runs from ${(Math.min(...d.binned.map((b: Any) => b.failure_rate)) * 100).toFixed(1)}% to ${(Math.max(...d.binned.map((b: Any) => b.failure_rate)) * 100).toFixed(1)}% across bins.` : "–", meaning: "Binning shows non-linear effects that a single correlation number hides (e.g. failures rising only at extremes).", limits: "Each bin holds only ~" + (d.binned[0]?.n ?? "?") + " records, so failure rates are noisy.",
            insight: (() => { const b = [...d.binned].sort((a: Any, c: Any) => c.failure_rate - a.failure_rate)[0]; return b ? `Highest failure rate: ${(b.failure_rate * 100).toFixed(1)}% near ${sx} ≈ ${b.x_mid.toFixed(1)} (${b.n} records).` : "–"; })(), concept: "Binning turns a continuous feature into ranges to reveal trends.", howToRead: "Follow the bars left to right to see how risk changes.", why: "Reveals risk zones for each signal.", technical: "pd.qcut on X (≤12 bins) then groupby mean." }}>
          <Bars data={d.binned.map((b: Any) => ({ ...b, label: b.x_mid.toFixed(1) }))} xKey="label" height={300} xLabel={`${x} (bin mean)`} yLabel={yIsTarget ? "Failure rate" : `Mean ${sy}`}
            tickFmt={yIsTarget ? (v) => `${(v * 100).toFixed(0)}%` : undefined} valueFmt={yIsTarget ? (v) => `${(v * 100).toFixed(2)}%` : undefined} series={[{ key: yIsTarget ? "failure_rate" : "y_mean", name: yIsTarget ? "Failure rate" : `Mean ${sy}`, color: yIsTarget ? C.bad : C.brand }]} />
        </ChartCard>
        <div className="grid gap-6 xl:grid-cols-2">
          {[["x", x, d.hist_x], ["y", y, d.hist_y]].map(([k, f, h]: Any) => h.length > 0 && (
            <ChartCard key={k} title={`Distribution of ${f.replace(/ \[.*/, "")}`} kind="eda" fileName={`hist_${k}`} csv={h} subtitle="20-bin histogram, stacked by failure status."
              explain={{ represents: `How ${f} is distributed across the filtered records.`, axes: `X: ${f}. Y: number of records.`, patterns: (() => { const m = [...h].sort((a: Any, b: Any) => b.normal + b.failure - a.normal - a.failure)[0]; return `Most common range: ${m.x0.toFixed(1)}–${m.x1.toFixed(1)} (${m.normal + m.failure} records).`; })(), meaning: "Shows typical operating range and unusual extremes.", limits: "Shape depends on bin count (20).",
                insight: (() => { const tot = h.reduce((a: number, b: Any) => a + b.normal + b.failure, 0), fl = h.reduce((a: number, b: Any) => a + b.failure, 0); return `${fl} of ${tot} records here are failures (${((fl / tot) * 100).toFixed(2)}%).`; })(), concept: "A histogram approximates a variable’s distribution.", howToRead: "Tall = common; red on top = failures.", why: "Context for the scatter plot above.", technical: "np.histogram with 20 equal bins over the filtered data." }}>
              <Bars data={h} xKey="label" height={260} stacked xLabel={f} yLabel="Records" series={[{ key: "normal", name: "Normal", color: C.slate }, { key: "failure", name: "Failure", color: C.bad }]} />
            </ChartCard>))}
        </div></>)}
    </div>
  );
}
