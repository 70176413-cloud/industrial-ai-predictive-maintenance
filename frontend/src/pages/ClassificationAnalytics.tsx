import { useState } from "react";
import { BarChart3 } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, SelectField, Segmented } from "../components/ui";
import { Bars } from "../charts/Bars";
import { Heatmap } from "../charts/Heatmap";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, fmt, pct } from "../charts/theme";
import { BIN_LABELS, MODEL_COLORS, modelShort, sortBy } from "../utils";

export default function ClassificationAnalytics() {
  const cls = useApi(() => api.classification(), []);
  const [sel, setSel] = useState("Random Forest");
  const [curveMode, setCurveMode] = useState<"selected" | "all">("all");
  const [impKind, setImpKind] = useState<"forest" | "perceptron">("forest");
  if (cls.error) return <ErrorBox error={cls.error} onRetry={cls.reload} />;
  if (!cls.data) return <Loading />;
  const d = cls.data, ev: Any[] = d.evaluation, det = d.detail[sel], row = ev.find((r) => r.model === sel)!;
  const cmx: number[][] = det.confusion_matrix, [[tn, fp], [fn, tp]] = cmx;
  const nPos = tp + fn, nNeg = tn + fp, prevalence = nPos / (nPos + nNeg);
  const names: string[] = d.models;
  const rocSeries = (curveMode === "all" ? names : [sel]).map((n) => ({ name: `${n} (AUC ${d.detail[n].roc.auc.toFixed(3)})`, color: MODEL_COLORS[n], line: true, hideDots: true, strokeWidth: n === sel ? 3.5 : 2, data: d.detail[n].roc.fpr.map((x: number, i: number) => ({ x, y: d.detail[n].roc.tpr[i] })) }));
  rocSeries.push({ name: "Chance (AUC 0.5)", color: "#8EA0BA", line: true, hideDots: true, strokeWidth: 1.5, dashed: true, data: [{ x: 0, y: 0 }, { x: 1, y: 1 }] } as Any);
  const prSeries = (curveMode === "all" ? names : [sel]).map((n) => ({ name: `${n} (AP ${d.detail[n].pr.ap.toFixed(3)})`, color: MODEL_COLORS[n], line: true, hideDots: true, strokeWidth: n === sel ? 3.5 : 2, data: d.detail[n].pr.recall.map((x: number, i: number) => ({ x, y: d.detail[n].pr.precision[i] })) }));
  prSeries.push({ name: `No-skill baseline (${pct(prevalence, 1)})`, color: "#8EA0BA", line: true, hideDots: true, strokeWidth: 1.5, dashed: true, data: [{ x: 0, y: prevalence }, { x: 1, y: prevalence }] } as Any);
  const rep = det.report;
  const precAt = (n: string, r0: number) => { const pr = d.detail[n].pr; let b = 0; pr.recall.forEach((r: number, i: number) => { if (r >= r0 && pr.precision[i] > b) b = pr.precision[i]; }); return b; };
  const repRows = ["0", "1", "macro avg", "weighted avg"].map((k) => ({ k, label: BIN_LABELS[k] ?? k, p: rep[k].precision, r: rep[k].recall, f: rep[k]["f1-score"], s: rep[k].support }));
  const aucBest = [...names].sort((a, b) => d.detail[b].roc.auc - d.detail[a].roc.auc)[0], apBest = [...names].sort((a, b) => d.detail[b].pr.ap - d.detail[a].pr.ap)[0];
  const impData = Object.entries((impKind === "forest" ? d.importance_forest : d.perceptron_weights) as Record<string, number>).sort((a, b) => Math.abs(a[1]) - Math.abs(b[1])).map(([k, v]) => ({ feature: k, value: v }));
  const topImp = [...impData].reverse()[0];
  const actualPred = [{ cls: "No Failure", actual: nNeg, predicted: tn + fn }, { cls: "Failure", actual: nPos, predicted: tp + fp }];
  const best = sortBy(ev, "cv_f1_mean")[0], f1Sorted = sortBy(ev, "f1");
  const accRows = [...sortBy(ev, "accuracy").map((r) => ({ name: modelShort(r.model), accuracy: r.accuracy, base: false })), { name: "Always “No Failure”", accuracy: d.majority_baseline_accuracy, base: true }];

  return (
    <div className="space-y-6">
      <PageHeader icon={<BarChart3 size={22} />} title="Classification Analytics" subtitle="Inspect any classifier from your notebook: confusion matrix, per-class report, ROC and precision–recall curves, comparisons and feature importance. Everything is computed on the 2,000-record test set unless labelled otherwise." />
      <div className="card p-5">
        <div className="grid gap-4 md:grid-cols-[320px_1fr]">
          <SelectField label="Select a model to inspect" value={sel} onChange={setSel} options={names.map((n) => ({ value: n, label: n + (n === best.model ? " ★ best by CV F1" : "") }))} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <MetricCard label="Accuracy" value={pct(row.accuracy, 1)} /><MetricCard label="Precision" value={fmt(row.precision, 3)} tone="cyan" /><MetricCard label="Recall" value={fmt(row.recall, 3)} tone="ok" />
            <MetricCard label="F1" value={fmt(row.f1, 3)} /><MetricCard label="ROC AUC" value={fmt(det.roc.auc, 3)} sub="derived" tone="warn" /><MetricCard label="Avg precision" value={fmt(det.pr.ap, 3)} sub="derived" tone="warn" />
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">Score used for curves: {det.score_type}. ROC/PR values are <b>derived</b> from the exported model’s scores on the notebook’s test split (the notebook itself does not compute them).</p>
      </div>
      <div className="card p-5">
        <h2 className="text-base font-bold text-navy-900">Metrics in plain English</h2>
        <div className="mt-2 grid gap-3 text-sm leading-relaxed text-ink md:grid-cols-2 xl:grid-cols-4">
          <div><b className="text-brand">Precision</b><br />Of all machines the model flagged as failing, how many really failed. Low precision = many false alarms.</div>
          <div><b className="text-brand">Recall</b><br />Of all machines that really failed, how many the model caught. Low recall = missed failures.</div>
          <div><b className="text-brand">F1-score</b><br />One number that is high only when precision and recall are both high (their harmonic mean).</div>
          <div><b className="text-brand">Why false negatives matter</b><br />A missed failure ({fn} for {sel}) means unplanned downtime; a false alarm ({fp}) only costs an inspection. Maintenance usually values recall, within limits.</div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title={`Confusion matrix — ${sel}`} kind="test" fileName={`confusion_${sel}`} csv={[{ actual: "No Failure", predicted: "No Failure", count: tn }, { actual: "No Failure", predicted: "Failure", count: fp }, { actual: "Failure", predicted: "No Failure", count: fn }, { actual: "Failure", predicted: "Failure", count: tp }]} subtitle="Counts of test records; colour shows the share within each actual class."
          explain={{ represents: "How many test machines the model classified correctly and incorrectly.", axes: "Rows: actual outcome. Columns: predicted outcome. Cells: counts and % of the actual row.", patterns: `${tp} failures caught, ${fn} missed, ${fp} false alarms, ${tn} correct normals.`, meaning: `Missing ${fn} of ${nPos} failures means ${pct(fn / nPos, 0)} of real failures would go unnoticed.`, limits: "Only " + nPos + " failures exist in the test set, so each miss moves recall by " + pct(1 / nPos, 1) + ".",
            insight: `${sel} catches ${pct(tp / nPos, 0)} of failures and ${pct(tp / (tp + fp || 1), 0)} of its alarms are correct.`, concept: "TP/TN/FP/FN: the four outcomes of a yes/no decision.", howToRead: "Top-left and bottom-right are correct. Bottom-left (missed failures) is the costly cell.", why: "Everything else (precision, recall…) is derived from these four numbers.", technical: "confusion_matrix(y_test, predictions) with labels [0, 1]." }}>
          <Heatmap rows={["No Failure", "Failure"]} cols={["No Failure", "Failure"]} values={cmx} colorBy="row" xTitle="Predicted" yTitle="Actual" cell={96} sub={(_, r, c) => `${(cmx[r][c] / (cmx[r][0] + cmx[r][1]) * 100).toFixed(1)}%`} />
        </ChartCard>
        <ChartCard title={`Classification report heatmap — ${sel}`} kind="test" fileName={`report_${sel}`} csv={repRows} subtitle="Precision, recall and F1 for each class."
          explain={{ represents: "The three main quality metrics for each class plus averages.", axes: "Rows: class or average. Columns: precision, recall, F1. Darker blue = closer to 1.", patterns: `Failure class: precision ${fmt(rep["1"].precision, 2)}, recall ${fmt(rep["1"]["recall"], 2)}, F1 ${fmt(rep["1"]["f1-score"], 2)}; No Failure class: F1 ${fmt(rep["0"]["f1-score"], 2)}.`, meaning: "The majority class almost always looks good; the failure row is the one that matters.", limits: "Weighted averages are dominated by the majority class; macro average treats both equally.",
            insight: `Weighted F1 (${fmt(rep["weighted avg"]["f1-score"], 2)}) is far higher than the failure-class F1 (${fmt(rep["1"]["f1-score"], 2)}) because normal records dominate.`, concept: "Per-class metrics treat each class as ‘positive’ in turn.", howToRead: "Look down the Failure row; ignore a bright No Failure row.", why: "Prevents being fooled by an average that hides the rare class.", technical: "classification_report(y_test, pred, output_dict=True, zero_division=0)." }}>
          <Heatmap rows={repRows.map((r) => r.label)} cols={["Precision", "Recall", "F1"]} values={repRows.map((r) => [r.p, r.r, r.f])} min={0} max={1} cell={92} label={(v) => v.toFixed(2)} sub={(_, r, c) => (c === 0 ? `n = ${repRows[r].s}` : "")} xTitle="Metric" yTitle="Class" />
        </ChartCard>

        <ChartCard title="ROC curves" kind="derived" fileName="roc_curves" subtitle="True-positive rate vs false-positive rate across all thresholds."
          controls={<Segmented value={curveMode} onChange={setCurveMode} label="Curves" options={[{ value: "all", label: "All models" }, { value: "selected", label: "Selected model" }]} />}
          explain={{ represents: "How well each model ranks failures above normal records, independent of any single threshold.", axes: "X-axis: false-positive rate (false alarms among normal records). Y-axis: true-positive rate (recall). Dashed diagonal: random guessing.", patterns: `${aucBest} has the highest AUC (${d.detail[aucBest].roc.auc.toFixed(3)}); ${sel} has ${det.roc.auc.toFixed(3)}.`, meaning: "Curves hugging the top-left corner separate failing from healthy machines better.", limits: "With only ~3% failures ROC looks optimistic because false-positive rate divides by many normal records; precision–recall (next chart) is more telling. Perceptron has no probabilities, so its curve uses its decision-function score.",
            insight: `AUC ranks ${aucBest} first, but at ${pct(prevalence, 1)} prevalence AUC differences can hide very different precision — compare with the PR curve.`, concept: "AUC = probability that a random failure gets a higher score than a random normal record.", howToRead: "Click legend entries to toggle models; zoom into the top-left to compare.", why: "Threshold-free view of ranking quality.", technical: "roc_curve / roc_auc_score on predict_proba[:,1] (or decision_function) for the notebook’s test split; curves thinned to ≤250 points." }}>
          <ZoomScatter height={380} xLabel="False-positive rate" yLabel="True-positive rate (recall)" xDomain={[0, 1]} yDomain={[0, 1]} series={rocSeries} />
        </ChartCard>
        <ChartCard title="Precision–recall curves" kind="derived" fileName="pr_curves" subtitle="Precision achieved at each recall level."
          explain={{ represents: "The trade-off between catching more failures (recall) and keeping alarms accurate (precision).", axes: "X-axis: recall. Y-axis: precision. Dashed line: precision of a model with no skill (= failure prevalence).", patterns: `${apBest} has the best average precision (${d.detail[apBest].pr.ap.toFixed(3)}); the baseline is only ${pct(prevalence, 1)}.`, meaning: "Pick an operating point: catching 80% of failures costs how many false alarms?", limits: "Curves are noisy with 68 positives; thresholds were not tuned in the notebook.",
            insight: `To reach recall ≥ 0.8 the best-AP model (${apBest}) can keep at most ${pct(precAt(apBest, 0.8), 0)} precision; ${sel} keeps ${pct(precAt(sel, 0.8), 0)}.`, concept: "Average precision (AP) summarises the PR curve; it is stricter than AUC on imbalanced data.", howToRead: "Higher and further right is better. Steps appear because few failures exist.", why: "Directly reflects the false-alarm cost of improving recall.", technical: "precision_recall_curve / average_precision_score on the same scores as the ROC chart." }}>
          <ZoomScatter height={380} xLabel="Recall" yLabel="Precision" xDomain={[0, 1]} yDomain={[0, 1]} series={prSeries} />
        </ChartCard>

        <ChartCard title="Precision vs recall by model" kind="test" fileName="precision_recall_models" csv={ev.map((r) => ({ model: r.model, precision: r.precision, recall: r.recall, f1: r.f1 }))} subtitle="Each dot is one model at its default threshold."
          explain={{ represents: "Where each classifier sits on the precision–recall trade-off.", axes: "X-axis: recall (failures caught). Y-axis: precision (alarm accuracy). Top-right is ideal.", patterns: `${f1Sorted[0].model} is closest to the top-right; ${sortBy(ev, "recall")[0].model} is far right but low.`, meaning: "Models on the right favour safety; models at the top favour fewer false alarms.", limits: "Single threshold per model (default 0.5 / decision rule).",
            insight: `${f1Sorted[0].model}: (recall ${fmt(f1Sorted[0].recall, 2)}, precision ${fmt(f1Sorted[0].precision, 2)}); ${sortBy(ev, "recall")[0].model}: (${fmt(sortBy(ev, "recall")[0].recall, 2)}, ${fmt(sortBy(ev, "recall")[0].precision, 2)}).`, concept: "Precision and recall usually trade off against each other.", howToRead: "Click legend items to hide models; zoom to separate close dots.", why: "Helps choose a model for your tolerance of false alarms vs misses.", technical: "Metrics from classification_results (precision_score, recall_score)." }}>
          <ZoomScatter height={360} xLabel="Recall" yLabel="Precision" xDomain={[0, 1.02]} yDomain={[0, 1.02]} series={ev.map((r) => ({ name: r.model, color: MODEL_COLORS[r.model], size: 140, data: [{ x: r.recall, y: r.precision }] }))} extra={() => []} />
        </ChartCard>
        <ChartCard title="F1-score comparison" kind="test" fileName="f1_comparison" csv={ev.map((r) => ({ model: r.model, f1: r.f1 }))} subtitle="Failure-class F1 on the test set."
          explain={{ represents: "The single balanced score of each model.", axes: "Y-axis: model. X-axis: F1 (0–1).", patterns: `${f1Sorted[0].model} ${fmt(f1Sorted[0].f1, 2)}; weakest ${f1Sorted[f1Sorted.length - 1].model} ${fmt(f1Sorted[f1Sorted.length - 1].f1, 2)}.`, meaning: "F1 collapses if either precision or recall is poor.", limits: "Test-set F1 only; the notebook selects by CV F1 (best: " + best.model + ").",
            insight: `${f1Sorted[0].model} is ${fmt(f1Sorted[0].f1 / f1Sorted[1].f1, 2)}× the runner-up’s F1 (${f1Sorted[1].model}).`, concept: "F1 = 2·P·R / (P + R).", howToRead: "Longer = better.", why: "Quick ranking for presentation.", technical: "f1_score(y_test, predictions, zero_division=0)." }}>
          <Bars horizontal data={[...f1Sorted].reverse().map((r) => ({ name: r.model, f1: r.f1 }))} xKey="name" series={[{ key: "f1", name: "Test F1", color: C.brand }]} height={320} xLabel="F1 score" domain={[0, 1]} yWidth={170} cellColor={(r) => (r.name === sel ? C.cyan : C.brand)} />
        </ChartCard>
        <ChartCard title="Accuracy comparison vs “always No Failure”" kind="test" fileName="accuracy_comparison" csv={accRows} subtitle="Accuracy looks high everywhere because failures are rare."
          explain={{ represents: "Overall accuracy of each model against a do-nothing baseline.", axes: "X-axis: model. Y-axis: accuracy (axis starts at 0.5).", patterns: `${ev.filter((r) => r.accuracy < d.majority_baseline_accuracy).length} of ${ev.length} models are less accurate than the baseline ${pct(d.majority_baseline_accuracy, 1)}.`, meaning: "Accuracy is a poor guide for rare failures.", limits: "Baseline is not a real strategy — it catches zero failures.",
            insight: `Best accuracy is ${pct(sortBy(ev, "accuracy")[0].accuracy, 1)} (${sortBy(ev, "accuracy")[0].model}) versus ${pct(d.majority_baseline_accuracy, 1)} for doing nothing.`, concept: "Accuracy = correct / total; majority baseline = always predict the common class.", howToRead: "Compare each bar with the grey baseline bar.", why: "Explains why F1 and recall are used.", technical: "accuracy_score and (y_test == 0).mean()." }}>
          <Bars data={accRows} xKey="name" series={[{ key: "accuracy", name: "Accuracy", color: C.brand }]} height={320} angle={25} yLabel="Accuracy" xLabel="Model" domain={[0.5, 1]} cellColor={(r) => (r.base ? C.slate : C.brand)} valueFmt={(v) => pct(v, 2)} />
        </ChartCard>

        <ChartCard title={`Actual vs predicted class counts — ${sel}`} kind="test" fileName={`actual_vs_predicted_${sel}`} csv={actualPred} subtitle="How many records of each class exist vs how many the model assigns to it."
          explain={{ represents: "Whether the model over- or under-predicts failures overall.", axes: "X-axis: class. Y-axis: number of test records (actual vs predicted).", patterns: `Actual failures: ${nPos}; predicted failures: ${tp + fp} (${tp + fp > nPos ? "over" : "under"}-predicting by ${Math.abs(tp + fp - nPos)}).`, meaning: tp + fp > nPos ? "The model raises more alarms than there are failures — expect false alarms." : "The model raises fewer alarms than failures — expect misses.", limits: "Equal counts do not mean equal records: they can still be the wrong ones.",
            insight: `${sel} predicts ${tp + fp} failures for ${nPos} real ones (ratio ${((tp + fp) / nPos).toFixed(2)}).`, concept: "Calibration of prediction volume.", howToRead: "Compare the two bars in each class group.", why: "Gives an intuition for the inspection workload.", technical: "Row/column sums of the confusion matrix." }}>
          <Bars data={actualPred} xKey="cls" series={[{ key: "actual", name: "Actual", color: C.navy2 }, { key: "predicted", name: "Predicted", color: C.cyan }]} height={300} xLabel="Class" yLabel="Records" scale="linear" valueFmt={(v) => v.toLocaleString()} />
        </ChartCard>
        <ChartCard title="Feature importance ranking" kind="notebook" fileName={`feature_${impKind}`} csv={impData} subtitle={impKind === "forest" ? "Random Forest impurity importance (all features raw)." : "Perceptron weights on standardised features (sign = direction)."}
          controls={<Segmented value={impKind} onChange={setImpKind} label="Source" options={[{ value: "forest", label: "Random Forest" }, { value: "perceptron", label: "Perceptron weights" }]} />}
          explain={{ represents: impKind === "forest" ? "How much each feature contributes to the forest’s splits." : "The learned linear weight of each standardised input.", axes: "Y-axis: feature. X-axis: " + (impKind === "forest" ? "importance (sums to 1)." : "weight (positive pushes towards ‘failure’)."), patterns: `${topImp.feature} is ranked first (${fmt(topImp.value, 3)}).`, meaning: "These are the signals a technician should watch.", limits: "Importance describes the model, not physical cause. Perceptron weights are relative to scaled inputs.",
            insight: `Top feature: ${topImp.feature}. The two smallest are ${impData.slice(0, 2).map((r) => r.feature).join(" and ")}.`, concept: impKind === "forest" ? "Impurity-based importance." : "A perceptron is a linear classifier; weights show direction and strength.", howToRead: "Longer bars (positive or negative) matter more.", why: "Interpretability for engineers and stakeholders.", technical: impKind === "forest" ? "forest_model.feature_importances_" : "perceptron_model.coef_[0] on StandardScaler inputs." }}>
          <Bars horizontal data={impData} xKey="feature" series={[{ key: "value", name: impKind === "forest" ? "Importance" : "Weight", color: C.brand }]} height={320} yWidth={170} xLabel={impKind === "forest" ? "Importance" : "Weight"} domain={impKind === "forest" ? [0, "auto"] : ["auto", "auto"]} cellColor={(r) => (r.value < 0 ? C.bad : C.brand)} valueFmt={(v) => v.toFixed(3)} />
        </ChartCard>
        <ChartCard title="Test-set class distribution" kind="eda" fileName="test_class_distribution" csv={Object.entries(d.test_class_counts).map(([k, v]) => ({ class: BIN_LABELS[k], records: v }))} subtitle="The stratified 20% test split used for every classification metric."
          explain={{ represents: "How many normal and failed machines the models were tested on.", axes: "X-axis: class. Y-axis: number of test records.", patterns: `${d.test_class_counts["1"]} failures vs ${d.test_class_counts["0"]} normals (${pct(prevalence, 2)} failures).`, meaning: "Because the split is stratified, the test set mirrors the full dataset’s failure rate.", limits: "Few failures make recall and F1 estimates uncertain.",
            insight: `Each failure missed lowers recall by ${pct(1 / d.test_class_counts["1"], 1)}.`, concept: "Stratified splitting keeps class proportions equal across train and test.", howToRead: "Compare bar heights.", why: "Reminds readers how little failure data the test relies on.", technical: "train_test_split(test_size=0.2, random_state=42, stratify=y)." }}>
          <Bars data={Object.entries(d.test_class_counts).map(([k, v]) => ({ cls: BIN_LABELS[k], records: v }))} xKey="cls" series={[{ key: "records", name: "Test records", color: C.brand }]} height={260} xLabel="Class" yLabel="Records" cellColor={(r) => (r.cls === "Failure" ? C.bad : C.slate)} valueFmt={(v) => v.toLocaleString()} />
        </ChartCard>
      </div>
    </div>
  );
}
