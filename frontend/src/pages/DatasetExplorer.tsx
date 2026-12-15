import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Database, Download, Search } from "lucide-react";
import { api, emptyFilters, filterQuery, Filters } from "../services/api";
import type { Any } from "../services/api";
import { useApi, useDebounced } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { FilterPanel } from "../components/Filters";
import { ErrorBox, Loading, MetricCard, Note, PageHeader } from "../components/ui";
import { Bars } from "../charts/Bars";
import { Donut } from "../charts/Donut";
import { C, pct } from "../charts/theme";

export default function DatasetExplorer() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ by: string; dir: "asc" | "desc" }>({ by: "UDI", dir: "asc" });
  const df = useDebounced(filters, 300), ds = useDebounced(search, 300);
  const sum = useApi(() => api.datasetSummary(), []);
  const ov = useApi(() => api.overview(""), []);
  const ranges = ov.data?.ranges;
  const base = `${filterQuery(df, ranges)}${ds ? `&search=${encodeURIComponent(ds)}` : ""}`;
  const q = `${base}&page=${page}&page_size=15&sort_by=${encodeURIComponent(sort.by)}&sort_dir=${sort.dir}`;
  const data = useApi(() => api.dataset(q), [q]);
  const setF = (f: Filters) => { setPage(1); setFilters(f); };
  if (sum.error) return <ErrorBox error={sum.error} onRetry={sum.reload} />;
  if (!sum.data) return <Loading />;
  const s = sum.data, d = data.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / 15)) : 1;
  const flags = Object.entries(s.failure_flag_counts).map(([k, v]) => ({ flag: k, count: v as number }));
  const missingCols = s.columns.filter((c: Any) => c.missing > 0);
  return (
    <div className="space-y-6">
      <PageHeader icon={<Database size={22} />} title="Dataset Explorer" subtitle="The exact AI4I 2020 records used by your notebook, with search, filters, column documentation and CSV export of the filtered view." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Rows" value={s.rows.toLocaleString()} /><MetricCard label="Columns" value={String(s.columns.length)} sub="incl. 3 notebook-derived" tone="cyan" />
        <MetricCard label="Missing values" value={String(s.total_missing)} sub={missingCols.length ? `${missingCols.length} columns affected` : "none in any column"} tone={s.total_missing ? "warn" : "ok"} />
        <MetricCard label="Failure rate" value={pct(s.target.failure / s.rows, 2)} sub={`${s.target.failure} failures`} tone="bad" />
      </div>
      <Note>{s.source_note} The columns <b>Failure Type</b>, <b>Split</b>/<b>Reg Split</b> and <b>Cluster</b> are added from the notebook’s own target logic, splits and K-Means model.</Note>
      <FilterPanel filters={filters} setFilters={setF} ranges={ranges} keys={["air", "process", "rpm", "torque", "wear"]} />
      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1"><Search size={16} className="absolute left-3 top-3 text-muted" /><input className="input pl-9" placeholder="Search Product ID, type, UDI or failure type…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search dataset" /></div>
          <a className="btn-primary" href={api.datasetDownloadUrl(base)} download><Download size={16} /> Download filtered CSV</a>
          <span className="text-sm text-muted">{d ? `${d.total.toLocaleString()} matching rows` : "…"}</span>
        </div>
        {data.error ? <ErrorBox error={data.error} onRetry={data.reload} /> : !d ? <Loading /> : d.total === 0 ? <Note tone="warn" title="No rows match">Try removing a filter or changing the search text.</Note> : (
          <>
            <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full divide-y divide-slate-200">
              <thead><tr>{d.columns.map((c: string) => <th key={c} className="th cursor-pointer select-none" onClick={() => { setSort(sort.by === c ? { by: c, dir: sort.dir === "asc" ? "desc" : "asc" } : { by: c, dir: "asc" }); setPage(1); }} aria-sort={sort.by === c ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}><span className="inline-flex items-center gap-1">{c}{sort.by === c && (sort.dir === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}</span></th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">{d.rows.map((r: Any) => <tr key={r.UDI} className="hover:bg-slate-50">{d.columns.map((c: string) => <td key={c} className={`td ${c === "Machine failure" && r[c] === 1 ? "font-bold text-bad" : ""}`}>{String(r[c])}</td>)}</tr>)}</tbody></table></div>
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-muted">Page {page} of {pages}</span>
              <div className="flex gap-2"><button className="btn-ghost px-3 py-1.5" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button><button className="btn-ghost px-3 py-1.5" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button></div>
            </div></>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Target distribution" kind="eda" fileName="target_distribution" csv={[{ status: "No failure", records: s.target.no_failure }, { status: "Failure", records: s.target.failure }]} subtitle="Machine failure label for all 10,000 records (not filtered)."
          explain={{ represents: "The class balance of the prediction target.", axes: "Slice size = records.", patterns: `${s.target.failure} failures vs ${s.target.no_failure.toLocaleString()} normal records.`, meaning: "Severe imbalance (about 1 failure per " + Math.round(s.target.no_failure / s.target.failure) + " normal records).", limits: "Synthetic data.", insight: `Failures are ${pct(s.target.failure / s.rows, 2)} of the dataset.`, concept: "Class imbalance.", howToRead: "Hover for counts.", why: "Drives the choice of metrics and class weights.", technical: "df['Machine failure'].value_counts()." }}>
          <Donut data={[{ name: "No failure", value: s.target.no_failure }, { name: "Failure", value: s.target.failure }]} colors={[C.slate, C.bad]} height={260} />
        </ChartCard>
        <ChartCard title="Failure-mode flag counts" kind="eda" fileName="failure_flags" csv={flags} subtitle="Records flagged for each failure mode (flags are targets, never model inputs)."
          explain={{ represents: "How many records carry each individual failure flag.", axes: "X: flag (TWF tool wear, HDF heat dissipation, PWF power, OSF overstrain, RNF random). Y: records.", patterns: `${[...flags].sort((a, b) => b.count - a.count)[0].flag} is the most common flag (${[...flags].sort((a, b) => b.count - a.count)[0].count}).`, meaning: "Flag totals can exceed the failure count because one record can carry several flags.", limits: "RNF-flagged records have Machine failure = 0 in this dataset.", insight: `Flags total ${flags.reduce((a, f) => a + f.count, 0)} versus ${s.target.failure} failed machines.`, concept: "Multi-label targets.", howToRead: "Compare bar heights.", why: "Source of the multiclass failure-type target.", technical: "df[['TWF','HDF','PWF','OSF','RNF']].sum()." }}>
          <Bars data={flags} xKey="flag" height={260} xLabel="Failure flag" yLabel="Records" series={[{ key: "count", name: "Records", color: C.brand }]} />
        </ChartCard>
      </div>
      <div className="card p-5"><h3 className="mb-3 text-base font-bold text-navy-900">Column descriptions & missing-value information</h3>
        <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full divide-y divide-slate-200"><thead><tr><th className="th">Column</th><th className="th">Type</th><th className="th">Missing</th><th className="th">Unique</th><th className="th">Description</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{s.columns.map((c: Any) => <tr key={c.name}><td className="td font-semibold">{c.name}</td><td className="td">{c.dtype}</td><td className="td">{c.missing}</td><td className="td">{c.unique}</td><td className="td !whitespace-normal">{c.description}</td></tr>)}</tbody></table></div>
        <h4 className="mb-2 mt-5 text-sm font-bold text-navy-900">Summary statistics (numeric features)</h4>
        <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full divide-y divide-slate-200"><thead><tr>{Object.keys(s.describe[0]).map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">{s.describe.map((r: Any) => <tr key={r.column}>{Object.values(r).map((v, i) => <td key={i} className="td">{String(v)}</td>)}</tr>)}</tbody></table></div>
      </div>
    </div>
  );
}
