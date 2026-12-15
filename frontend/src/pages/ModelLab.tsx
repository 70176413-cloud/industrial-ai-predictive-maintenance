import { FlaskConical } from "lucide-react";
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { ErrorBox, Loading, Note, PageHeader, SortTable } from "../components/ui";
import { Bars } from "../charts/Bars";
import { C, fmt, pct } from "../charts/theme";
import { MODEL_COLORS, modelShort, sortBy } from "../utils";

const f3 = (v: Any) => fmt(v, 4);

export default function ModelLab() {
  const mm = useApi(() => api.modelMetrics(), []);
  if (mm.error) return <ErrorBox error={mm.error} onRetry={mm.reload} />;
  if (!mm.data) return <Loading />;
  const m = mm.data, cm: Any[] = m.classification.evaluation, rg: Any[] = m.regression.evaluation;
  const baseline = m.classification.majority_baseline_accuracy;
  const bestCv = sortBy(cm, "cv_f1_mean")[0], bestF1 = sortBy(cm, "f1")[0], bestRec = sortBy(cm, "recall")[0], widest = sortBy(cm, "gap")[0];
  const bestRg = sortBy(rg, "cv_r2_mean")[0];
  const noBeat = cm.filter((r) => r.accuracy < baseline);
  const radar = ["precision", "recall", "f1", "balanced_accuracy", "accuracy"].map((k) => { const row: Any = { metric: { precision: "Precision", recall: "Recall", f1: "F1", balanced_accuracy: "Balanced acc.", accuracy: "Accuracy" }[k] }; cm.forEach((r) => (row[r.model] = r[k])); return row; });
  const lowGap = [...cm].sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))[0];
  const rgNear = rg.filter((r) => ["Linear Regression", "L1 Regularization (Lasso)", "L2 Regularization (Ridge)"].includes(r.model));
  const spread = Math.max(...rgNear.map((r) => r.rmse)) - Math.min(...rgNear.map((r) => r.rmse));
  const polyRow = rg.find((r) => r.model === "Polynomial Regression")!, linRow = rg.find((r) => r.model === "Linear Regression")!;

  return (
    <div className="space-y-6">
      <PageHeader icon={<FlaskConical size={22} />} title="Model Lab" subtitle="Every algorithm implemented in your notebook, side by side. Classification and regression use different metrics and are kept separate; training, cross-validation and test scores are labelled because they are not interchangeable." />
      <div className="card p-5">
        <h2 className="text-base font-bold text-navy-900">Which model performs best, and why?</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink">
          <li><b>Classifier — {bestCv.model}</b> wins the notebook’s selection rule (highest cross-validation F1 = {fmt(bestCv.cv_f1_mean)} ± {fmt(bestCv.cv_std)}). On the held-out test set it reaches precision {fmt(bestCv.precision)}, recall {fmt(bestCv.recall)}, F1 {fmt(bestCv.f1)}.</li>
          <li>The highest recall comes from <b>{bestRec.model}</b> ({fmt(bestRec.recall)}), but its precision is only {fmt(bestRec.precision)}, so most of its alarms would be false alarms.</li>
          <li><b>Regressor — {bestRg.model}</b> has the best cross-validation R² ({fmt(bestRg.cv_r2_mean)}), test R² {fmt(bestRg.r2)}, RMSE {fmt(bestRg.rmse, 2)} Nm.</li>
          <li>Accuracy is misleading: always predicting “No Failure” scores {pct(baseline, 1)}. {noBeat.length} of {cm.length} classifiers score <i>below</i> that baseline on accuracy because they trade accuracy for catching failures.</li>
        </ul>
      </div>

      <h2 className="text-lg font-bold text-navy-900">Classification — predicting machine failure</h2>
      <Note>Metrics below describe the <b>failure class</b> (positive class = 1) on the 2,000-record test set, plus 5-fold cross-validation F1 on the 8,000 training records.</Note>
      <ChartCard title="Classification metrics table" kind="mixed" fileName="classification_table" csv={cm} subtitle="Click a column header to sort. Best classifier by CV F1 is highlighted."
        explain={{ represents: "All classification metrics from the notebook for every classifier.", axes: "Rows: models. Columns: test-set metrics (accuracy … F1), cross-validation F1 mean/std, training F1 and train–test gap.", patterns: `Test F1 ranges from ${fmt(sortBy(cm, "f1", false)[0].f1, 2)} (${sortBy(cm, "f1", false)[0].model}) to ${fmt(bestF1.f1, 2)} (${bestF1.model}).`, meaning: "Compare recall and precision together; check the gap for overfitting.", limits: "Only 68 failures in the test set; metrics are noisy. CV used F1 only (no CV accuracy in the notebook).",
          insight: `${widest.model} has the largest train–test gap (${fmt(widest.gap, 3)}); ${lowGap.model} the smallest (${fmt(lowGap.gap, 3)}).`, concept: "Train–test gap = training F1 − test F1. A large gap can indicate overfitting.", howToRead: "Sort by CV F1 (the notebook’s selection rule), then check test F1 for an independent estimate.", why: "Choosing by cross-validation avoids tuning to the test set.", technical: "Metrics from evaluate_classifier(); CV via cross_val_score(StratifiedKFold(5), scoring='f1'); gap = Training F1 − F1 Score." }}>
        <SortTable rowKey="model" defaultSort="cv_f1_mean" highlight={(r) => r.model === bestCv.model} rows={cm} columns={[
          { key: "model", label: "Model" }, { key: "accuracy", label: "Accuracy", fmt: f3, hint: "Overall share correct — misleading with imbalance" }, { key: "balanced_accuracy", label: "Balanced acc.", fmt: f3 },
          { key: "precision", label: "Precision", fmt: f3 }, { key: "recall", label: "Recall", fmt: f3 }, { key: "f1", label: "Test F1", fmt: f3 }, { key: "cv_f1_mean", label: "CV F1 mean", fmt: f3 },
          { key: "cv_std", label: "CV std", fmt: f3 }, { key: "train_f1", label: "Train F1", fmt: f3 }, { key: "gap", label: "Train–test gap", fmt: f3 }]} />
      </ChartCard>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Cross-validation F1 (mean ± std)" kind="cv" fileName="cv_f1" csv={cm.map((r) => ({ model: r.model, cv_f1_mean: r.cv_f1_mean, cv_std: r.cv_std }))} subtitle="5-fold stratified CV on the training data; error bars = one standard deviation."
          explain={{ represents: "Average F1 across five training folds, and how much it varies.", axes: "X-axis: model. Y-axis: mean F1 of the failure class. Whiskers: standard deviation across folds.", patterns: `${bestCv.model} leads at ${fmt(bestCv.cv_f1_mean)}; its fold-to-fold standard deviation is ±${fmt(bestCv.cv_std)}.`, meaning: "A model whose whiskers do not overlap with others is reliably better.", limits: "Folds contain few failures each (~54), so the spread is wide. Scaling is refit inside each fold.",
            insight: `Gap between best (${bestCv.model}) and runner-up (${sortBy(cm, "cv_f1_mean")[1].model}): ${fmt(bestCv.cv_f1_mean - sortBy(cm, "cv_f1_mean")[1].cv_f1_mean, 3)} F1.`, concept: "k-fold cross-validation trains on k−1 folds and validates on the remaining one, k times.", howToRead: "Taller bar = better; short whisker = stable.", why: "This is the notebook’s official model-selection signal.", technical: "cross_val_score(model, X_train, y_train, cv=StratifiedKFold(5, shuffle=True, random_state=42), scoring='f1')." }}>
          <Bars data={sortBy(cm, "cv_f1_mean").map((r) => ({ name: modelShort(r.model), mean: r.cv_f1_mean, std: r.cv_std }))} xKey="name" height={320} angle={25} yLabel="CV F1" xLabel="Model" series={[{ key: "mean", name: "CV F1 mean", color: C.violet, errorKey: "std" }]} />
        </ChartCard>
        <ChartCard title="Train–test gap (overfitting check)" kind="mixed" fileName="train_test_gap" csv={cm.map((r) => ({ model: r.model, training_f1: r.train_f1, test_f1: r.f1, gap: r.gap }))} subtitle="Training F1 minus test F1."
          explain={{ represents: "How much better each model does on data it was trained on than on new data.", axes: "X-axis: model. Y-axis: training F1 − test F1 (0 = no gap).", patterns: `${widest.model} has the biggest gap (${fmt(widest.gap, 2)}); ${cm.filter((r) => r.gap <= 0.02).length} models have a gap ≤ 0.02.`, meaning: "Low-gap models with low scores underfit; high-gap models may memorise.", limits: "A large gap is a warning sign, not proof. A tiny gap can also just mean the model is simple and weak.",
            insight: widest.model === bestCv.model ? `${widest.model} has both the best CV F1 and the widest train–test gap (${fmt(widest.gap, 2)}): part of its training performance does not carry over to new data.` : `${widest.model} has the widest gap (${fmt(widest.gap, 2)}); the best CV model (${bestCv.model}) has a gap of ${fmt(bestCv.gap, 2)}.`, concept: "Overfitting vs underfitting: complexity helps until the model starts memorising noise.", howToRead: "Bars near zero = consistent across train and test.", why: "Guides how far to trust training performance.", technical: "Training F1 from a clone of each pipeline re-fit on X_train; gap = Training F1 − Test F1." }}>
          <Bars data={sortBy(cm, "gap").map((r) => ({ name: modelShort(r.model), gap: r.gap }))} xKey="name" height={320} angle={25} yLabel="Train F1 − test F1" xLabel="Model" series={[{ key: "gap", name: "Train–test gap", color: C.warn }]} cellColor={(r) => (r.gap > 0.2 ? C.bad : r.gap > 0.1 ? C.warn : C.ok)} />
        </ChartCard>
        <ChartCard title="Model comparison radar" kind="test" fileName="model_radar" csv={radar} className="xl:col-span-2" subtitle="Five test-set metrics per classifier; click a legend entry to hide a model."
          explain={{ represents: "The overall metric profile of each classifier.", axes: "Each spoke is a metric (0 at the centre, 1 at the rim). Each coloured polygon is a model.", patterns: `${bestF1.model} has the highest F1; ${cm.filter((r) => r.recall >= 0.8 && r.precision < 0.2).length} model(s) reach recall ≥ 0.8 with precision below 0.2.`, meaning: "A good maintenance model needs a polygon that is large on both precision and recall.", limits: "Radar charts exaggerate area differences and mix metrics with different baselines (accuracy is inflated by imbalance).",
            insight: `${bestRec.model} peaks on recall (${fmt(bestRec.recall, 2)}) but only reaches precision ${fmt(bestRec.precision, 2)}; ${bestF1.model} balances both (${fmt(bestF1.precision, 2)} / ${fmt(bestF1.recall, 2)}).`, concept: "Multiple metrics capture different error types: false alarms (precision) vs missed failures (recall).", howToRead: "Compare shapes, not just area; hide models to isolate two at a time.", why: "Shows trade-offs quickly across many models.", technical: "precision/recall/F1/balanced accuracy/accuracy from the test split." }}>
          <div className="h-[400px]"><ResponsiveContainer width="100%" height="100%"><RadarChart data={radar} outerRadius="72%">
            <PolarGrid stroke={C.grid} /><PolarAngleAxis dataKey="metric" tick={{ fill: "#18243A", fontSize: 12 }} /><PolarRadiusAxis angle={90} domain={[0, 1]} tick={{ fill: "#46556B", fontSize: 10 }} />
            {cm.map((r) => <Radar key={r.model} name={r.model} dataKey={r.model} stroke={MODEL_COLORS[r.model]} fill={MODEL_COLORS[r.model]} fillOpacity={0.07} strokeWidth={2} isAnimationActive={false} />)}
            <Tooltip formatter={(v: number) => v.toFixed(3)} /><Legend wrapperStyle={{ fontSize: 12 }} /></RadarChart></ResponsiveContainer></div>
        </ChartCard>
      </div>

      <h2 className="pt-2 text-lg font-bold text-navy-900">Regression — estimating torque</h2>
      <Note>Regression metrics are in torque units (Nm) or unitless R², and cannot be compared with classification scores. Inputs: air temperature, process temperature, rotational speed, tool wear (torque excluded).</Note>
      <ChartCard title="Regression metrics table" kind="mixed" fileName="regression_table" csv={rg} subtitle="Click a column to sort; best regressor by CV R² is highlighted."
        explain={{ represents: "All regression metrics from the notebook.", axes: "Rows: models. Columns: test R², RMSE, MAE, MSE, CV R² mean/std, training R² and train–test gap.", patterns: `${polyRow.model} improves test R² from ${fmt(linRow.r2, 3)} to ${fmt(polyRow.r2, 3)}; Linear, Lasso and Ridge differ by only ${fmt(spread, 3)} Nm RMSE.`, meaning: polyRow.rmse < linRow.rmse ? "Adding squared/interaction terms lowers the error, whereas regularisation barely changes it." : "Adding squared/interaction terms does not lower the error here.", limits: "Single fixed split plus 5-fold CV; Lasso alpha and Ridge alpha were not tuned.",
          insight: `Best CV R² = ${fmt(bestRg.cv_r2_mean)} (${bestRg.model}); its gap between training and test R² is only ${fmt(bestRg.gap, 3)}.`, concept: "Regularisation (L1/L2) shrinks coefficients to reduce overfitting.", howToRead: "Higher R², lower RMSE/MAE = better.", why: "Confirms that polynomial features, not regularisation, drive the improvement.", technical: "R² from r2_score; RMSE = √MSE; CV via KFold(5, shuffle, 42) on the training split." }}>
        <SortTable rowKey="model" defaultSort="cv_r2_mean" highlight={(r) => r.model === bestRg.model} rows={rg} columns={[
          { key: "model", label: "Model" }, { key: "r2", label: "Test R²", fmt: f3 }, { key: "rmse", label: "RMSE [Nm]", fmt: f3 }, { key: "mae", label: "MAE [Nm]", fmt: f3 }, { key: "mse", label: "MSE", fmt: f3 },
          { key: "cv_r2_mean", label: "CV R² mean", fmt: f3 }, { key: "cv_std", label: "CV std", fmt: f3 }, { key: "train_r2", label: "Train R²", fmt: f3 }, { key: "gap", label: "Train–test gap", fmt: f3 }]} />
      </ChartCard>
      <ChartCard title="Regression generalisation: train vs CV vs test R²" kind="mixed" fileName="regression_generalisation" csv={rg.map((r) => ({ model: r.model, train_r2: r.train_r2, cv_r2_mean: r.cv_r2_mean, test_r2: r.r2 }))} subtitle="Three evaluation setups for R² (higher is better)."
        explain={{ represents: "How well each regressor explains torque on training data, in cross-validation, and on the test set.", axes: "X-axis: model. Y-axis: R² (0–1).", patterns: `All four models have nearly equal bars across the three setups (largest gap ${fmt(Math.max(...rg.map((r) => Math.abs(r.gap))), 3)}).`, meaning: "Little sign of overfitting: results on new data match training results.", limits: "Similar bars say consistency, not that the model is accurate enough — R² of the best model is only " + fmt(bestRg.r2, 2) + ".",
          insight: `${bestRg.model} leads on all three bars (${fmt(bestRg.train_r2, 3)} / ${fmt(bestRg.cv_r2_mean, 3)} / ${fmt(bestRg.r2, 3)}).`, concept: "Generalisation: how well a model performs on data it has not seen.", howToRead: "Bars within a model should be similar; a drop on the right indicates overfitting.", why: "Supports using the model for new machines.", technical: "model.score on training data; cross_val_score mean; r2_score on the test split." }}>
        <Bars data={rg.map((r) => ({ name: modelShort(r.model), train: r.train_r2, cv: r.cv_r2_mean, test: r.r2 }))} xKey="name" height={300} yLabel="R²" xLabel="Model" domain={[0, 1]} series={[{ key: "train", name: "Training R²", color: C.navy2 }, { key: "cv", name: "CV R² (mean)", color: C.cyan }, { key: "test", name: "Test R²", color: C.brand }]} />
      </ChartCard>
      <div className="card p-4"><h3 className="text-sm font-bold text-navy-900">Model connection status</h3>
        <p className="mt-1 text-xs text-muted">Each fitted notebook object is reloaded by the backend and its test-set predictions are checked against the notebook’s own results.</p>
        <div className="mt-2 flex flex-wrap gap-2">{Object.entries(m.verified).map(([k, v]) => <span key={k} className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${v ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-red-50 text-red-800 ring-red-200"}`}>{v ? "✓" : "✗"} {k}</span>)}</div></div>
    </div>
  );
}
