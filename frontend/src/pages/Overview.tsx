import { useMemo, useState } from "react";
import { Activity, AlertOctagon, CheckCircle2, Database, FlaskConical, Percent, Trophy } from "lucide-react";
import { api, emptyFilters, filterQuery, Filters } from "../services/api";
import type { Any } from "../services/api";
import { useApi, useDebounced } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { FilterPanel } from "../components/Filters";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, Segmented } from "../components/ui";
import { Bars } from "../charts/Bars";
import { Donut } from "../charts/Donut";
import { Heatmap } from "../charts/Heatmap";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, CLUSTER_COLORS, fmt, pct } from "../charts/theme";
import { FAILURE_COLORS, FEATURES, modelShort, pearson, sortBy, strengthWord } from "../utils";

const Step = ({ n, t, d }: { n: number; t: string; d: string }) => (
  <div className="flex min-w-[150px] flex-1 items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{n}</div>
    <div><div className="text-sm font-bold text-navy-900">{t}</div><div className="text-xs leading-relaxed text-muted">{d}</div></div>
  </div>
);

export default function Overview() {
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [ranges, setRanges] = useState<Record<string, [number, number]> | undefined>();
  const debounced = useDebounced(filters, 300);
  const q = filterQuery(debounced, ranges);
  const ov = useApi(async () => { const d = await api.overview(q); setRanges((r) => r ?? d.ranges); return d; }, [q]);
  const mm = useApi(() => api.modelMetrics(), []);
  const clu = useApi(() => api.clusters(), []);
  const [histKey, setHistKey] = useState("torque");
  const [sx, setSx] = useState("rpm"), [sy, setSy] = useState("torque");

  const d = ov.data, m = mm.data;
  const err = ov.error || mm.error || clu.error;
  const hist = useMemo(() => (d ? d.histograms[histKey] : []), [d, histKey]);
  const scatter = useMemo(() => {
    if (!d) return null;
    const xs: number[] = d.scatter_sample.map((r: Any) => r[FEATURES[sx].col]), ys: number[] = d.scatter_sample.map((r: Any) => r[FEATURES[sy].col]);
    const mk = (f: number) => d.scatter_sample.filter((r: Any) => r["Machine failure"] === f).map((r: Any) => ({ x: r[FEATURES[sx].col], y: r[FEATURES[sy].col], type: r.Type }));
    return { n: mk(0), f: mk(1), r: sx === sy ? 1 : pearson(xs, ys) };
  }, [d, sx, sy]);

  if (err && !d) return <ErrorBox error={err} onRetry={() => { ov.reload(); mm.reload(); clu.reload(); }} />;
  if (!d || !m || !clu.data) return <Loading />;
  const f = d.filtered, cm = m.classification.evaluation as Any[], rg = m.regression.evaluation as Any[];
  const empty = f.total === 0;

  // ---- insights computed from the data ----
  const typeRows = d.by_type.filter((t: Any) => t.records > 0);
  const hiType = [...typeRows].sort((a: Any, b: Any) => b.failure_rate - a.failure_rate)[0];
  const loType = [...typeRows].sort((a: Any, b: Any) => a.failure_rate - b.failure_rate)[0];
  const ftTotal = d.failure_types_among_failures.reduce((a: number, r: Any) => a + r.count, 0);
  const topFt = d.failure_types_among_failures[0];
  const hb = hist.filter((h: Any) => h.normal + h.failure >= 25).map((h: Any) => ({ ...h, share: h.failure / (h.normal + h.failure) })).sort((a: Any, b: Any) => b.share - a.share)[0];
  const modeBin = [...hist].sort((a: Any, b: Any) => b.normal + b.failure - (a.normal + a.failure))[0];
  const corr = d.correlation;
  let best = { a: "", b: "", r: 0 }; let bestTarget = { a: "", r: 0 };
  if (corr) corr.columns.forEach((a: string, i: number) => corr.columns.forEach((b: string, j: number) => {
    if (j > i) { const r = corr.matrix[i][j]; if (r === null) return; if (b === "Machine failure") { if (Math.abs(r) > Math.abs(bestTarget.r)) bestTarget = { a, r }; } else if (Math.abs(r) > Math.abs(best.r)) best = { a, b, r }; }
  }));
  const bestF1 = sortBy(cm, "f1")[0];
  const hiRecLowPrec = cm.filter((r) => r.recall >= 0.8 && r.precision < 0.2).map((r) => r.model);
  const rgNear = rg.filter((r) => ["Linear Regression", "L1 Regularization (Lasso)", "L2 Regularization (Ridge)"].includes(r.model));
  const rgSpread = Math.max(...rgNear.map((r) => r.rmse)) - Math.min(...rgNear.map((r) => r.rmse));
  const gapMax = sortBy(cm, "gap")[0];
  const top3names = Object.entries(m.classification.importance_forest as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k.replace(/ \[.*/, ""));
  const lowImp = Object.entries(m.classification.importance_forest as Record<string, number>).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([k]) => k);
  const bestCvRow = cm.find((r) => r.model === m.classification.best.model);
  const imp = Object.entries(m.classification.importance_forest as Record<string, number>).sort((a, b) => b[1] - a[1]);
  const impRows = [...imp].reverse().map(([k, v]) => ({ feature: k, importance: v }));
  const topImp = imp[0], top3 = imp.slice(0, 3).reduce((a, [, v]) => a + v, 0);
  const cl = clu.data, feats: string[] = m.meta.features;
  const profRows = feats.map((ft) => { const row: Any = { feature: ft.replace(" [K]", "").replace(" [rpm]", "").replace(" [Nm]", "").replace(" [min]", "") }; cl.centroids_standardized.forEach((c: Any, i: number) => (row[`Cluster ${i}`] = c[ft])); return row; });
  let widest = { f: "", s: 0 };
  profRows.forEach((r: Any) => { const v = cl.centroids_standardized.map((_: Any, i: number) => r[`Cluster ${i}`]); const s = Math.max(...v) - Math.min(...v); if (s > widest.s) widest = { f: r.feature, s }; });

  return (
    <div className="space-y-6">
      <PageHeader icon={<Activity size={22} />} title="Executive Overview" subtitle="A real-data summary of the AI4I 2020 machine dataset and the models trained in your notebook. Use the filters to slice the exploratory charts; model results are fixed notebook outputs." />
      <FilterPanel filters={filters} setFilters={setFilters} ranges={ranges} />
      {empty && <Note tone="warn" title="No records match these filters">Widen a range or press Reset to see charts again.</Note>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <MetricCard label="Total records" value={f.total.toLocaleString()} sub={f.total !== d.full.total ? `of ${d.full.total.toLocaleString()} in dataset` : "full dataset"} icon={<Database size={18} />} />
        <MetricCard label="Machine failures" value={f.failures.toLocaleString()} icon={<AlertOctagon size={18} />} tone="bad" />
        <MetricCard label="Normal records" value={f.normal.toLocaleString()} icon={<CheckCircle2 size={18} />} tone="ok" />
        <MetricCard label="Failure rate" value={f.failure_pct === null ? "–" : `${f.failure_pct.toFixed(2)}%`} icon={<Percent size={18} />} tone="warn" />
        <MetricCard label="Best classifier" value={m.classification.best.model} sub={`CV F1 ${fmt(m.classification.best.cv_f1_mean)} · test F1 ${fmt(m.classification.best.f1)}`} icon={<Trophy size={18} />} tone="cyan" hint="Chosen by the notebook using training cross-validation F1" />
        <MetricCard label="Best regressor" value={m.regression.best.model} sub={`CV R² ${fmt(m.regression.best.cv_r2_mean)} · test R² ${fmt(m.regression.best.r2)}`} icon={<FlaskConical size={18} />} tone="cyan" hint="Chosen by the notebook using training cross-validation R²" />
      </div>

      <div className="card p-5">
        <h2 className="text-base font-bold text-navy-900">About this project</h2>
        <p className="mt-1 max-w-4xl text-sm leading-relaxed text-ink">Unexpected machine failures cause downtime and cost. The notebook asks whether simple operating measurements (temperatures, speed, torque, tool wear, machine type) can flag failure conditions and estimate torque. It trains and compares several models on a synthetic, 10,000-row dataset, and this app serves exactly those fitted models. The data are synthetic, so results do not prove real-factory performance.</p>
        <div className="mt-4 flex flex-wrap gap-2.5">
          <Step n={1} t="Dataset" d="AI4I 2020, 10,000 records" /><Step n={2} t="Preprocess" d="One-hot Type, 80/20 split, scaling" />
          <Step n={3} t="Train models" d="7 classifiers · 4 regressors · K-Means · PCA" /><Step n={4} t="Cross-validate" d="5-fold on training data only" />
          <Step n={5} t="Test" d="Held-out 20% for final scores" /><Step n={6} t="Serve" d="FastAPI loads the fitted models" />
        </div>
      </div>

      {!empty && (
        <div className="grid gap-6 xl:grid-cols-2">
          <ChartCard title="Machine failure vs no failure" kind="eda" fileName="failure_distribution" csv={[{ status: "No failure", records: f.normal }, { status: "Failure", records: f.failures }]}
            subtitle="Share of records in the current filter selection."
            explain={{ represents: "How many records are normal versus failures in the selected data.", axes: "Each slice is a share of all selected records; slice size = number of records.", patterns: `Failures are only ${f.failure_pct?.toFixed(2)}% of the selection, so the two classes are very imbalanced.`, meaning: "Rare failures mean a model can look accurate while missing nearly every failure, so recall and precision matter more than accuracy.", limits: "Dataset is synthetic; real plants may have different failure rates.",
              insight: `${f.failures} of ${f.total.toLocaleString()} records are failures (${f.failure_pct?.toFixed(2)}%). A model that always predicts “No failure” would be ${(100 - (f.failure_pct ?? 0)).toFixed(1)}% accurate — which is why accuracy alone is misleading here.`,
              concept: "Class imbalance: when one class is much rarer than the other, accuracy rewards ignoring the rare class.", howToRead: "Compare the size of the small red slice with the large grey slice; hover for exact counts.", why: "It explains why the notebook uses class weights, precision, recall, F1 and balanced accuracy.", technical: "Counts of Machine failure (0/1) after applying the filter panel on the full 10,000-row dataset." }}>
            <Donut data={[{ name: "No failure", value: f.normal }, { name: "Failure", value: f.failures }]} colors={[C.slate, C.bad]} center={<div><div className="text-2xl font-extrabold text-navy-900">{f.failure_pct?.toFixed(1)}%</div><div className="text-xs text-muted">failure rate</div></div>} />
          </ChartCard>

          <ChartCard title="Failure type distribution (failed machines only)" kind="eda" fileName="failure_types" csv={d.failure_types_among_failures}
            subtitle="Notebook target logic: one flag → that type; several flags → Multiple Failures; no flag → Unknown Failure."
            explain={{ represents: "How the failed records split across the failure categories defined in the notebook.", axes: "Y-axis: failure category. X-axis: number of failed records in the current selection.", patterns: topFt ? `${topFt.type} is the largest category with ${topFt.count} failures (${((topFt.count / ftTotal) * 100).toFixed(0)}% of failures).` : "No failures in the selection.", meaning: "Different failure types need different maintenance actions (e.g. tooling vs. cooling vs. power), so knowing the mix guides spare-part and inspection planning.", limits: "Several categories have very few examples, so any model for them is unreliable. “Random Failure” does not appear: in this dataset RNF-flagged rows have Machine failure = 0.",
              insight: topFt ? `${topFt.type} accounts for ${topFt.count} of ${ftTotal} failures; the rarest category has only ${d.failure_types_among_failures[d.failure_types_among_failures.length - 1].count}.` : "No failures selected.",
              concept: "Multiclass classification predicts one label out of several categories.", howToRead: "Longer bars = more failures of that type. Colours are consistent across the app.", why: "Rare classes are hard to learn; macro F1 on the Failure Type page treats every class equally.", technical: "Built from TWF/HDF/PWF/OSF/RNF flags as in the notebook (y_multi). “No Failure” is excluded here to keep failures visible." }}>
            <Bars horizontal data={[...d.failure_types_among_failures].reverse()} xKey="type" series={[{ key: "count", name: "Failures", color: C.brand }]} xLabel="Number of failed records" height={300} cellColor={(r) => FAILURE_COLORS[r.type] ?? C.brand} />
          </ChartCard>

          <ChartCard title="Machine type distribution and failure rate" kind="eda" fileName="machine_types" csv={d.by_type} subtitle="Product quality variants L, M and H."
            explain={{ represents: "Number of records per machine type, with the failure rate of each type.", axes: "X-axis: machine type. Bars: records (blue) and failures (red).", patterns: hiType ? `Type ${hiType.type} has the highest failure rate (${pct(hiType.failure_rate, 2)}); type ${loType.type} the lowest (${pct(loType.failure_rate, 2)}).` : "No data.", meaning: "If one type fails more often, it may deserve closer monitoring.", limits: "Differences between types can be small and are not tested for statistical significance here.",
              insight: hiType ? `Type ${hiType.type} fails ${loType.failure_rate > 0 ? (hiType.failure_rate / loType.failure_rate).toFixed(1) + "× as often as" : "more than"} type ${loType.type} in this selection (${hiType.failures} of ${hiType.records} records).` : "–",
              concept: "Categorical features are one-hot encoded: Type_L and Type_M columns (H is the baseline).", howToRead: "Compare bar heights across types; use the failure-rate tooltip for exact values.", why: "Type is one of the 7 model inputs.", technical: "Counts via groupby on Type with the current filters." }}>
            <Bars data={d.by_type} xKey="type" height={280} xLabel="Machine type" yLabel="Records" series={[{ key: "records", name: "Records", color: C.brand }, { key: "failures", name: "Failures", color: C.bad }]} valueFmt={(v) => v.toLocaleString()} />
          </ChartCard>

          <ChartCard title="Feature distributions" kind="eda" fileName={`distribution_${histKey}`} csv={hist} subtitle="Stacked histogram: normal vs failure records."
            controls={<Segmented label="Feature" value={histKey} onChange={setHistKey} options={Object.entries(FEATURES).map(([k, v]) => ({ value: k, label: v.short }))} />}
            explain={{ represents: `Distribution of ${FEATURES[histKey].col} across the selected records, split into normal and failed machines.`, axes: `X-axis: ${FEATURES[histKey].col} in 25 equal-width bins. Y-axis: number of records.`, patterns: modeBin ? `Most records sit near ${modeBin.x0.toFixed(1)}–${modeBin.x1.toFixed(1)} ${FEATURES[histKey].unit}.` : "–", meaning: hb ? `Failures are most concentrated around ${hb.x0.toFixed(1)}–${hb.x1.toFixed(1)} ${FEATURES[histKey].unit} (${(hb.share * 100).toFixed(1)}% of records in that bin fail).` : "Too few records per bin for a reliable failure share.", limits: "Bins with few records give noisy failure shares; only bins with ≥ 25 records are compared.",
              insight: hb ? `The highest failure share (${(hb.share * 100).toFixed(1)}%) is in the ${hb.x0.toFixed(1)}–${hb.x1.toFixed(1)} ${FEATURES[histKey].unit} bin, versus ${f.failure_pct?.toFixed(2)}% overall.` : "Not enough data per bin.",
              concept: "A histogram groups a continuous measurement into ranges to show its shape.", howToRead: "Tall bars = common values. Red on top = failures in that range.", why: "Spotting ranges where failures cluster hints at which sensors matter for prediction.", technical: "np.histogram with 25 equal-width bins over the full-dataset min–max, counted separately for each class." }}>
            <Bars data={hist} xKey="label" height={290} stacked xLabel={`${FEATURES[histKey].col}`} yLabel="Records" angle={0}
              series={[{ key: "normal", name: "Normal", color: C.slate }, { key: "failure", name: "Failure", color: C.bad }]} valueFmt={(v) => v.toLocaleString()} />
          </ChartCard>

          {corr && (
            <ChartCard title="Correlation heatmap" kind="eda" fileName="correlation" csv={corr.columns.flatMap((a: string, i: number) => corr.columns.map((b: string, j: number) => ({ feature_a: a, feature_b: b, pearson_r: corr.matrix[i][j] })))}
              subtitle="Pearson correlation between numeric features and the failure label (current filters)."
              explain={{ represents: "How strongly each pair of measurements moves together.", axes: "Rows and columns are the same variables. Blue = positive, red = negative; darker = stronger (−1 to +1).", patterns: best.a ? `Strongest feature pair: ${best.a.replace(/ \[.*/, "")} & ${best.b.replace(/ \[.*/, "")} (r = ${best.r.toFixed(2)}, ${strengthWord(best.r)} relationship).` : "Too little variation for a correlation.", meaning: "Strongly correlated inputs carry overlapping information; correlation with failure shows which signals move with failures.", limits: "Correlation measures linear association only and does not prove cause. A 0/1 label limits what Pearson can show.",
                insight: !bestTarget.a ? "Machine failure does not vary in this selection, so its correlation is undefined (shown as n/a)." : `The input most correlated with Machine failure is ${bestTarget.a.replace(/ \[.*/, "")} (r = ${bestTarget.r.toFixed(2)}). ${corr.matrix[3][2] === null ? "" : `Torque and rotational speed are linked at r = ${corr.matrix[3][2].toFixed(2)}.`}`,
                concept: "Pearson correlation r ranges from −1 (opposite) to +1 (together); 0 means no linear link.", howToRead: "Find a row and a column; the cell colour/number is their correlation. The diagonal is always 1.", why: "Helps decide whether features are redundant (collinear) and which relate to failure.", technical: "DataFrame.corr() on the five numeric inputs plus Machine failure for the filtered rows." }}>
              <Heatmap rows={corr.columns.map((c: string) => c.replace(/ \[.*/, ""))} cols={corr.columns.map((c: string) => c.replace(/ \[.*/, ""))} values={corr.matrix.map((row: (number | null)[]) => row.map((v) => v ?? 0))} mode="diverging" min={-1} max={1} cell={64} label={(v, r, c) => (corr.matrix[r][c] === null ? "n/a" : v.toFixed(2))} />
            </ChartCard>)}

          {scatter && (
            <ChartCard title="Feature relationship scatter" kind="eda" fileName={`scatter_${sx}_${sy}`} csv={[...scatter.n.map((p: Any) => ({ ...p, failure: 0 })), ...scatter.f.map((p: Any) => ({ ...p, failure: 1 }))]}
              subtitle="Up to 1,500 randomly sampled records from the current selection."
              controls={<><label className="text-xs font-semibold text-muted">X <select className="input ml-1 inline-block w-auto py-1.5" value={sx} onChange={(e) => setSx(e.target.value)}>{Object.entries(FEATURES).map(([k, v]) => <option key={k} value={k}>{v.short}</option>)}</select></label>
                <label className="text-xs font-semibold text-muted">Y <select className="input ml-1 inline-block w-auto py-1.5" value={sy} onChange={(e) => setSy(e.target.value)}>{Object.entries(FEATURES).map(([k, v]) => <option key={k} value={k}>{v.short}</option>)}</select></label></>}
              explain={{ represents: `Each dot is one machine record plotted by ${FEATURES[sx].short} and ${FEATURES[sy].short}; red dots are failures.`, axes: `X: ${FEATURES[sx].col}. Y: ${FEATURES[sy].col}.`, patterns: `Pearson r = ${scatter.r.toFixed(2)} (${strengthWord(scatter.r)} linear relationship).`, meaning: "Regions where red dots gather show operating conditions linked to failure.", limits: "Sample of the data for speed; the full analysis is on the Feature Explorer page.",
                insight: `Across ${scatter.n.length + scatter.f.length} plotted records, ${FEATURES[sx].short} and ${FEATURES[sy].short} have r = ${scatter.r.toFixed(2)}; ${scatter.f.length} failure points are highlighted.`,
                concept: "Scatter plots reveal relationships, clusters and outliers between two measurements.", howToRead: "Use the zoom buttons to inspect dense areas; click legend items to hide a class.", why: "Torque vs speed shows the physical operating envelope in which failures happen.", technical: "Random sample (seed 42) of the filtered rows; Pearson r computed on the plotted sample." }}>
              <ZoomScatter height={340} xLabel={FEATURES[sx].col} yLabel={FEATURES[sy].col} series={[{ name: "No failure", color: C.slate, data: scatter.n, size: 16 }, { name: "Failure", color: C.bad, data: scatter.f, size: 30 }]} extra={(p) => [`Type: ${p.type}`]} />
            </ChartCard>)}
        </div>
      )}

      <h2 className="pt-2 text-lg font-bold text-navy-900">Model results from the notebook</h2>
      <Note>These charts show fixed notebook results and ignore the filters above. Test-set, cross-validation and training scores are labelled on each card because they answer different questions.</Note>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Classification model comparison" kind="test" fileName="classification_comparison" csv={cm} subtitle="Failure-class metrics on the held-out 20% test set (2,000 records)."
          explain={{ represents: "Four test-set metrics for each of the seven classifiers.", axes: "X-axis: model. Y-axis: score from 0 to 1 (higher is better). Click legend entries to hide metrics.", patterns: `${bestF1.model} has the highest test F1 (${fmt(bestF1.f1)}). ${hiRecLowPrec.length ? hiRecLowPrec.join(" and ") + " reach recall ≥ 0.8 but precision below 0.2." : "No model combines recall ≥ 0.8 with precision below 0.2."}`, meaning: "High recall means few missed failures; high precision means few false alarms. A useful model needs both.", limits: "Test set has only 68 failures, so scores can shift with a different split.",
            insight: `${bestF1.model}: precision ${fmt(bestF1.precision)}, recall ${fmt(bestF1.recall)}, F1 ${fmt(bestF1.f1)}. The best recall is ${fmt(sortBy(cm, "recall")[0].recall)} (${sortBy(cm, "recall")[0].model}) but with precision ${fmt(sortBy(cm, "recall")[0].precision)}.`,
            concept: "Precision = correct alarms / all alarms. Recall = failures caught / all failures. F1 = their harmonic mean.", howToRead: "Compare bars of the same colour across models, then look at how the four metrics trade off within a model.", why: "In maintenance, a missed failure (low recall) can be costly, but too many false alarms (low precision) waste inspections.", technical: "precision/recall/f1 with zero_division=0 on the positive class (Machine failure = 1); balanced accuracy = mean recall of both classes." }}>
          <Bars data={cm.map((r) => ({ ...r, name: modelShort(r.model) }))} xKey="name" height={330} angle={25} yLabel="Score (0–1)" xLabel="Model" domain={[0, 1]}
            series={[{ key: "precision", name: "Precision", color: C.brand }, { key: "recall", name: "Recall", color: C.cyan }, { key: "f1", name: "F1", color: C.ok }, { key: "balanced_accuracy", name: "Balanced accuracy", color: C.warn }]} />
        </ChartCard>

        <ChartCard title="Regression model comparison (torque)" kind="test" fileName="regression_comparison" csv={rg} subtitle="Error in newton-metres on the held-out test set — lower is better."
          explain={{ represents: "How far each regression model’s torque predictions are from the real values.", axes: "X-axis: model. Y-axis: error in Nm. RMSE punishes large errors more than MAE.", patterns: `${sortBy(rg, "rmse", false)[0].model} has the lowest RMSE (${fmt(sortBy(rg, "rmse", false)[0].rmse, 2)} Nm). Linear, Lasso and Ridge differ by only ${fmt(rgSpread, 3)} Nm in RMSE.`, meaning: "Smaller errors give more trustworthy torque estimates for monitoring.", limits: `Judge RMSE against the torque range of the data; the best model’s test R² is ${fmt(m.regression.best.r2, 3)}, so some variation remains unexplained.`,
            insight: `RMSE: Polynomial ${fmt(rg.find((r) => r.model === "Polynomial Regression")?.rmse, 2)} Nm vs Linear ${fmt(rg.find((r) => r.model === "Linear Regression")?.rmse, 2)} Nm.`,
            concept: "Regression predicts a number. RMSE and MAE measure typical error size.", howToRead: "Shorter bars = better. Compare RMSE vs MAE: a large gap means a few big misses.", why: "Shows that adding non-linear terms helps, while L1/L2 regularisation does not (few features, little overfitting).", technical: "RMSE = √MSE; MAE = mean |actual − predicted|, all on the 2,000-record regression test split." }}>
          <Bars data={rg.map((r) => ({ ...r, name: modelShort(r.model) }))} xKey="name" height={330} yLabel="Error [Nm]" xLabel="Model" series={[{ key: "rmse", name: "RMSE [Nm]", color: C.brand }, { key: "mae", name: "MAE [Nm]", color: C.cyan }]} />
        </ChartCard>

        <ChartCard title="Training vs validation vs testing (F1)" kind="mixed" fileName="train_cv_test_f1" csv={cm.map((r) => ({ model: r.model, training_f1: r.train_f1, cv_f1_mean: r.cv_f1_mean, test_f1: r.f1 }))} subtitle="Failure-class F1 under three different evaluation setups."
          explain={{ represents: "The same F1 score measured on training data, in 5-fold cross-validation, and on the test set.", axes: "X-axis: model. Y-axis: F1. Three bars per model: training (fit data), validation (CV mean on training folds), testing (held-out).", patterns: `${gapMax.model} scores ${fmt(gapMax.train_f1, 2)} on training but ${fmt(gapMax.f1, 2)} on test — the largest gap (${fmt(gapMax.gap, 2)}).`, meaning: "A big train–test gap hints at overfitting: the model memorised training failures.", limits: "The gap is a hint, not proof, as noted in your notebook. These are different evaluation setups, so compare them only as a trend.",
            insight: `Best cross-validation F1: ${bestCvRow?.model} (${fmt(bestCvRow?.cv_f1_mean)}). Largest train–test gap: ${gapMax.model} (${fmt(gapMax.gap, 2)}).`,
            concept: "Overfitting: great training scores but weaker results on unseen data.", howToRead: "Look for bars that fall steeply from left (training) to right (testing).", why: "Model selection in the notebook uses cross-validation, not the test set, to avoid choosing based on test luck.", technical: "Training F1: model re-fit on X_train and scored on X_train. CV: StratifiedKFold(5, shuffle, seed 42) on training data. Test: 20% held-out." }}>
          <Bars data={cm.map((r) => ({ name: modelShort(r.model), train: r.train_f1, cv: r.cv_f1_mean, test: r.f1 }))} xKey="name" height={330} angle={25} yLabel="F1 score" xLabel="Model" domain={[0, 1]}
            series={[{ key: "train", name: "Training F1", color: C.navy2 }, { key: "cv", name: "Cross-validation F1", color: C.cyan }, { key: "test", name: "Test F1", color: C.brand }]} />
        </ChartCard>

        <ChartCard title="Random Forest feature importance" kind="notebook" fileName="feature_importance" csv={impRows} subtitle="Which inputs the binary Random Forest relied on most."
          explain={{ represents: "How much each input reduces uncertainty across all trees in the Random Forest.", axes: "Y-axis: input feature. X-axis: importance (all bars sum to 1).", patterns: `${topImp[0]} ranks first (${fmt(topImp[1], 2)}); the top three features hold ${(top3 * 100).toFixed(0)}% of the total.`, meaning: `${top3names.join(", ")} are the signals the model relies on most.`, limits: `Importance shows usage, not cause, and favours continuous features. The least used: ${lowImp.join(", ")}.`,
            insight: `${imp.slice(0, 3).map(([k]) => k.replace(/ \[.*/, "")).join(", ")} together account for ${(top3 * 100).toFixed(0)}% of the forest’s importance.`,
            concept: "Impurity-based importance: features that split the data cleanly get higher scores.", howToRead: "Longer bar = the forest used that feature more.", why: "Tells engineers which sensors are most informative for failure.", technical: "forest_model.feature_importances_ from the notebook’s RandomForestClassifier(n_estimators=100, class_weight='balanced')." }}>
          <Bars horizontal data={impRows} xKey="feature" series={[{ key: "importance", name: "Importance", color: C.brand }]} height={320} xLabel="Feature importance" yWidth={170} valueFmt={(v) => v.toFixed(3)} />
        </ChartCard>

        <ChartCard title="K-Means cluster profiles" kind="notebook" fileName="cluster_profiles" csv={profRows} className="xl:col-span-2" subtitle="Cluster centres in standardised units (0 = dataset average)."
          explain={{ represents: "The typical operating conditions of each of the 3 K-Means clusters.", axes: "X-axis: input feature. Y-axis: standard deviations above (+) or below (−) the training average.", patterns: `${widest.f} separates the clusters most (spread of ${widest.s.toFixed(2)} SD between clusters).`, meaning: "Clusters describe groups of similar operating states, which can guide separate monitoring thresholds.", limits: "Clusters are operating profiles, NOT confirmed failure categories. k = 3 is an illustrative choice in your notebook.",
            insight: `Failure rates by cluster: ${cl.summary.map((s: Any) => `C${s.Cluster} ${pct(s.Failure_Rate, 1)}`).join(", ")} — only modest differences, so clusters alone do not predict failure.`,
            concept: "K-Means groups similar rows without using the failure label (unsupervised learning).", howToRead: "Compare coloured bars within each feature group to see how the clusters differ.", why: "Reveals natural operating modes of the machines.", technical: "kmeans_model.cluster_centers_ on StandardScaler-scaled training data (k=3, n_init=10, seed 42)." }}>
          <Bars data={profRows} xKey="feature" height={320} xLabel="Feature" yLabel="Standardised centre (SD)" series={cl.centroids_standardized.map((_: Any, i: number) => ({ key: `Cluster ${i}`, name: `Cluster ${i}`, color: CLUSTER_COLORS[i] }))} />
        </ChartCard>

      </div>
    </div>
  );
}
