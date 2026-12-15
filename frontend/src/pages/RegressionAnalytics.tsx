import { useMemo, useState } from "react";
import { LineChart as LineIcon } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, SelectField, Segmented } from "../components/ui";
import { Bars } from "../charts/Bars";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, fmt } from "../charts/theme";
import { MODEL_COLORS, mean, modelShort, sortBy } from "../utils";

export default function RegressionAnalytics() {
  const reg = useApi(() => api.regression(), []);
  const rel = useApi(() => api.relationship(`x=${encodeURIComponent("Rotational speed [rpm]")}&y=${encodeURIComponent("Torque [Nm]")}`), []);
  const [sel, setSel] = useState("Polynomial Regression");
  const [metric, setMetric] = useState<"r2" | "rmse" | "mae">("r2");
  const d = reg.data;
  const calc = useMemo(() => {
    if (!d) return null;
    const actual: number[] = d.extra.actual, pred: number[] = d.detail[sel].predicted, res: number[] = d.detail[sel].residual;
    const ev = d.evaluation.find((r: Any) => r.model === sel);
    const mu = mean(res), sd = Math.sqrt(mean(res.map((r) => (r - mu) ** 2)));
    const lo = Math.min(...res), hi = Math.max(...res), nb = 25, w = (hi - lo) / nb;
    const bins = Array.from({ length: nb }, (_, i) => ({ label: (lo + i * w + w / 2).toFixed(1), count: 0, x0: lo + i * w }));
    res.forEach((r) => { bins[Math.min(nb - 1, Math.floor((r - lo) / w))].count++; });
    const within = res.filter((r) => Math.abs(r) <= ev.rmse).length / res.length;
    const order = actual.map((_, i) => i).sort((a, b) => actual[a] - actual[b]); const step = Math.ceil(order.length / 160);
    const rank = order.filter((_, i) => i % step === 0);
    const amin = Math.min(...actual), amax = Math.max(...actual);
    return { actual, pred, res, ev, mu, sd, bins, within, rank, amin, amax };
  }, [d, sel]);
  if (reg.error) return <ErrorBox error={reg.error} onRetry={reg.reload} />;
  if (!d || !calc) return <Loading />;
  const { actual, pred, res, ev, mu, sd, bins, within, rank, amin, amax } = calc;
  const names: string[] = Object.keys(d.detail), evs: Any[] = d.evaluation;
  const lo = Math.min(amin, ...pred), hi = Math.max(amax, ...pred);
  const ptsAP = actual.map((x, i) => ({ x, y: pred[i] }));
  const ptsRes = pred.map((x, i) => ({ x, y: res[i] }));
  const biggest = res.reduce((m, r, i) => (Math.abs(r) > Math.abs(res[m]) ? i : m), 0);
  const rngRows = d.extra.error_bins.map((b: string, i: number) => { const row: Any = { range: `${b} Nm (n=${d.detail[names[0]].error_by_range[i].n})` }; names.forEach((n) => (row[n] = d.detail[n].error_by_range[i].mae)); return row; });
  const rngRowsFull = d.extra.error_bins.map((b: string, i: number) => ({ b, mae: d.detail[sel].error_by_range[i].mae, n: d.detail[sel].error_by_range[i].n })).filter((r: Any) => r.mae !== null);
  const worst = sortBy(rngRowsFull, "mae")[0], bestR = sortBy(rngRowsFull, "mae", false)[0];
  const grid: number[] = d.extra.rpm_grid, poly: number[] = d.detail["Polynomial Regression"].curve_vs_rpm, lin: number[] = d.detail["Linear Regression"].curve_vs_rpm;
  const diffs = grid.map((_, i) => Math.abs(poly[i] - lin[i])); const maxDiffI = diffs.indexOf(Math.max(...diffs));
  const metricRows = sortBy(evs, metric, metric === "r2").map((r) => ({ name: modelShort(r.model), v: r[metric], model: r.model }));
  const mLabel = { r2: "R²", rmse: "RMSE [Nm]", mae: "MAE [Nm]" }[metric];
  const coefs: Any[] = d.coefficients;
  const dataPts = rel.data && !rel.data.insufficient ? rel.data.points.map((p: Any) => ({ x: p.x, y: p.y })) : [];
  const medians = d.extra.curve_fixed_at_training_median;

  return (
    <div className="space-y-6">
      <PageHeader icon={<LineIcon size={22} />} title="Regression Analytics" subtitle="How well can torque be estimated from air temperature, process temperature, rotational speed and tool wear? Explore the four regression models from your notebook on the 2,000-record test split." />
      <div className="card p-5"><div className="grid gap-4 md:grid-cols-[320px_1fr]">
        <SelectField label="Select a regression model" value={sel} onChange={setSel} options={names.map((n) => ({ value: n, label: n }))} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><MetricCard label="R²" value={fmt(ev.r2, 4)} tone="cyan" /><MetricCard label="RMSE" value={`${fmt(ev.rmse, 3)} Nm`} /><MetricCard label="MAE" value={`${fmt(ev.mae, 3)} Nm`} tone="ok" /><MetricCard label="CV R² mean" value={fmt(ev.cv_r2_mean, 4)} sub={`± ${fmt(ev.cv_std, 4)}`} tone="warn" /></div></div></div>
      <div className="card p-5"><h2 className="text-base font-bold text-navy-900">What should an ideal regression look like?</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink">An ideal model puts every dot on the diagonal (actual = predicted), leaves residuals (actual − predicted) scattered randomly around 0 with no pattern, and has a bell-shaped residual histogram centred on 0. Curves or funnels in the residual plot mean the model is missing structure; very long tails mean occasional large misses. Errors are measured in Nm, the same unit as torque.</p></div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title={`Actual vs predicted torque — ${sel}`} kind="test" fileName={`actual_vs_predicted_${sel}`} csv={ptsAP.map((p) => ({ actual: p.x, predicted: p.y }))} subtitle={`${ptsAP.length.toLocaleString()} test machines; dashed line = perfect prediction.`}
          explain={{ represents: "Predicted torque for every test machine against its true torque.", axes: "X: actual torque [Nm]. Y: predicted torque [Nm]. Dashed red line: y = x.", patterns: `The cloud follows the diagonal with typical vertical spread ±${fmt(ev.rmse, 1)} Nm (RMSE).`, meaning: "Predictions are directionally right but not precise enough to replace a torque sensor.", limits: `R² = ${fmt(ev.r2, 3)}: ${((1 - ev.r2) * 100).toFixed(0)}% of torque variance is unexplained by these four inputs.`,
            insight: `${sel} explains ${(ev.r2 * 100).toFixed(1)}% of torque variance; MAE ${fmt(ev.mae, 2)} Nm.`, concept: "R² compares your model with simply predicting the average torque.", howToRead: "Closer to the dashed line = better; zoom in to inspect bands.", why: "The most direct check of a regression model.", technical: "Predictions from the exported fitted pipeline on X_reg_test." }}>
          <ZoomScatter height={400} xLabel="Actual torque [Nm]" yLabel="Predicted torque [Nm]" xDomain={[lo - 1, hi + 1]} yDomain={[lo - 1, hi + 1]} series={[{ name: "Test machines", color: MODEL_COLORS[sel], data: ptsAP, size: 14 }, { name: "Perfect (y = x)", color: C.bad, data: [{ x: lo, y: lo }, { x: hi, y: hi }], line: true, dashed: true, hideDots: true }]} />
        </ChartCard>
        <ChartCard title={`Residual plot — ${sel}`} kind="derived" fileName={`residuals_${sel}`} csv={ptsRes.map((p) => ({ predicted: p.x, residual: p.y }))} subtitle="Residual = actual − predicted, plotted against the prediction."
          explain={{ represents: "Prediction errors, to detect patterns the model failed to capture.", axes: "X: predicted torque [Nm]. Y: residual [Nm] (positive = model under-predicted). Red line: zero error.", patterns: `Mean residual ${fmt(mu, 3)} Nm; the largest miss is ${fmt(res[biggest], 1)} Nm at predicted ${fmt(pred[biggest], 1)} Nm.`, meaning: "Random scatter around zero is good; a curve or funnel would indicate missing non-linearity or uneven error.", limits: "Residuals come from one test split; a visible pattern may partly be chance.",
            insight: `${(within * 100).toFixed(0)}% of residuals lie within ±RMSE (${fmt(ev.rmse, 1)} Nm); standard deviation ${fmt(sd, 2)} Nm.`, concept: "Residual analysis checks model assumptions.", howToRead: "Look for shapes, not individual dots.", why: "Reveals where predictions are least reliable.", technical: "residual = y_reg_test − model.predict(X_reg_test)." }}>
          <ZoomScatter height={400} xLabel="Predicted torque [Nm]" yLabel="Residual [Nm]" series={[{ name: "Residuals", color: C.cyan, data: ptsRes, size: 14 }, { name: "Zero error", color: C.bad, data: [{ x: lo, y: 0 }, { x: hi, y: 0 }], line: true, hideDots: true, dashed: true }]} />
        </ChartCard>
        <ChartCard title={`Residual distribution — ${sel}`} kind="derived" fileName={`residual_hist_${sel}`} csv={bins.map((b) => ({ residual_bin_centre: b.label, count: b.count }))} subtitle="Histogram of prediction errors."
          explain={{ represents: "How often each error size occurs.", axes: "X: residual [Nm] (bin centre). Y: number of test machines.", patterns: `Centre ${fmt(mu, 2)} Nm, spread ${fmt(sd, 2)} Nm (SD).`, meaning: "A narrow, centred bell means consistent estimates; wide or skewed tails mean occasional large errors.", limits: "Histogram shape depends on bin width (25 bins here).",
            insight: `${(within * 100).toFixed(0)}% of errors are within ±${fmt(ev.rmse, 1)} Nm; for a normal distribution about 68% would be.`, concept: "Errors of a well-specified linear model are roughly bell-shaped.", howToRead: "Tall bars near 0 = most predictions are close.", why: "Helps set realistic tolerance bands.", technical: "np-style histogram of residuals in 25 equal bins." }}>
          <Bars data={bins} xKey="label" height={320} xLabel="Residual [Nm]" yLabel="Test machines" series={[{ key: "count", name: "Machines", color: C.violet }]} cellColor={(r) => (Math.abs(+r.label) <= ev.rmse ? C.brand : C.slate)} />
        </ChartCard>
        <ChartCard title="Predicted vs actual (sorted line view)" kind="test" fileName={`line_comparison_${sel}`} csv={rank.map((i, k) => ({ rank: k, actual: actual[i], predicted: pred[i] }))} subtitle="Test machines sorted by actual torque (every n-th machine shown)."
          explain={{ represents: "The same predictions as lines, ordered from lowest to highest actual torque.", axes: "X: machine rank by actual torque. Y: torque [Nm].", patterns: `The predicted line is ${Math.abs(mean(rank.slice(0, 20).map((i) => res[i]))) > Math.abs(mean(rank.slice(-20).map((i) => res[i]))) ? "furthest from" : "closest to"} the actual line at the lowest torques (mean residual ${fmt(mean(rank.slice(0, 20).map((i) => res[i])), 1)} Nm at the low end, ${fmt(mean(rank.slice(-20).map((i) => res[i])), 1)} Nm at the high end).`, meaning: "Models that flatten the extremes under-predict high torque and over-predict low torque.", limits: "Display uses a subsample of " + rank.length + " machines.",
            insight: `At the low end the model over/under-predicts by ${fmt(mean(rank.slice(0, 20).map((i) => res[i])), 1)} Nm on average; at the high end by ${fmt(mean(rank.slice(-20).map((i) => res[i])), 1)} Nm.`, concept: "Regression to the mean: models shrink extreme values towards the average.", howToRead: "The closer the blue line hugs the navy line, the better.", why: "Shows bias at extreme torque.", technical: "Sorted by y_reg_test; every ceil(n/160)-th point drawn." }}>
          <ZoomScatter height={380} xLabel="Test machines sorted by actual torque (rank)" yLabel="Torque [Nm]" series={[{ name: "Actual", color: C.navy2, line: true, hideDots: true, data: rank.map((i, k) => ({ x: k, y: actual[i] })) }, { name: "Predicted", color: MODEL_COLORS[sel], line: true, hideDots: true, data: rank.map((i, k) => ({ x: k, y: pred[i] })) }]} />
        </ChartCard>

        <ChartCard title="Regression model comparison" kind="test" fileName={`regression_${metric}`} csv={evs.map((r) => ({ model: r.model, r2: r.r2, rmse: r.rmse, mae: r.mae }))} subtitle={`${mLabel} for each model on the test set.`}
          controls={<Segmented value={metric} onChange={setMetric} label="Metric" options={[{ value: "r2", label: "R²" }, { value: "rmse", label: "RMSE" }, { value: "mae", label: "MAE" }]} />}
          explain={{ represents: `${mLabel} of each regression model.`, axes: `X: model. Y: ${mLabel}${metric === "r2" ? " (higher is better)" : " (lower is better)"}.`, patterns: `Best: ${metricRows[0].model} (${fmt(metricRows[0].v, 3)}); worst: ${metricRows[metricRows.length - 1].model} (${fmt(metricRows[metricRows.length - 1].v, 3)}).`, meaning: `Spread between the best and worst model: ${fmt(Math.abs(metricRows[0].v - metricRows[metricRows.length - 1].v), 3)} (${mLabel}).`, limits: "Single test split; no confidence intervals.",
            insight: `Spread between best and worst ${mLabel}: ${fmt(Math.abs(metricRows[0].v - metricRows[metricRows.length - 1].v), 3)}.`, concept: metric === "r2" ? "R²: share of variance explained." : metric === "rmse" ? "RMSE: root of the mean squared error — punishes large misses." : "MAE: average absolute miss.", howToRead: "Compare bar heights; switch metric above.", why: "Choosing among models by multiple error measures.", technical: "r2_score, mean_squared_error (RMSE = √MSE), mean_absolute_error." }}>
          <Bars data={metricRows} xKey="name" height={300} xLabel="Model" yLabel={mLabel} series={[{ key: "v", name: mLabel, color: C.brand }]} domain={metric === "r2" ? [0, 1] : [0, "auto"]} cellColor={(r) => (r.model === sel ? C.cyan : C.brand)} />
        </ChartCard>
        <ChartCard title="Error by torque range" kind="derived" fileName="error_by_torque_range" csv={rngRows} subtitle="Mean absolute error within bands of actual torque."
          explain={{ represents: "Whether prediction error depends on how high the real torque is.", axes: "X: actual torque band (n = test machines in the band). Y: MAE [Nm].", patterns: worst ? `For ${sel}, error is highest in the ${worst.b} Nm band (${fmt(worst.mae, 2)} Nm) and lowest in ${bestR.b} (${fmt(bestR.mae, 2)} Nm).` : "–", meaning: "Where error is high, estimates are least trustworthy.", limits: "Bands with few machines (small n) give noisy MAE.",
            insight: worst ? `${sel}’s MAE in the ${worst.b} Nm band is ${(worst.mae / bestR.mae).toFixed(1)}× its MAE in the ${bestR.b} Nm band.` : "–", concept: "Heteroscedasticity: error size changes with the target level.", howToRead: "Compare bars of one colour across ranges, then models within a range.", why: "Operating limits for trusting torque estimates.", technical: "pd.cut on actual torque with bins [0,20,30,40,50,100); MAE per bin." }}>
          <Bars data={rngRows} xKey="range" height={300} xLabel="Actual torque band" yLabel="MAE [Nm]" series={names.map((n) => ({ key: n, name: modelShort(n), color: MODEL_COLORS[n] }))} />
        </ChartCard>
        <ChartCard title="Polynomial regression relationship: torque vs rotational speed" kind="derived" className="xl:col-span-2" fileName="poly_relationship" csv={grid.map((g, i) => ({ rpm: g, polynomial: poly[i], linear: lin[i] }))} subtitle={`Dots: dataset records. Curves: model predictions as rpm varies, holding other inputs at the training median (air ${fmt(medians["Air temperature [K]"], 1)} K, process ${fmt(medians["Process temperature [K]"], 1)} K, wear ${fmt(medians["Tool wear [min]"], 0)} min).`}
          explain={{ represents: "The non-linear relationship the polynomial model learned compared with a straight-line model.", axes: "X: rotational speed [rpm]. Y: torque [Nm]. Dots: observed records (sample). Curves: model prediction.", patterns: `The curve bends: polynomial and linear predictions differ most near ${fmt(grid[maxDiffI], 0)} rpm (${fmt(diffs[maxDiffI], 1)} Nm apart).`, meaning: `Predicted torque ${poly[0] > poly[poly.length - 1] ? "falls" : "rises"} as speed increases, and the polynomial curve is ${Math.max(...diffs) > 1 ? "visibly curved away from" : "close to"} the straight-line fit.`, limits: "A 1-D slice with other inputs fixed; real predictions vary with all four inputs, so dots scatter around the curve.",
            insight: `Between ${fmt(grid[0], 0)} and ${fmt(grid[grid.length - 1], 0)} rpm the polynomial curve changes by ${fmt(poly[0] - poly[poly.length - 1], 1)} Nm, while the linear fit changes by ${fmt(lin[0] - lin[lin.length - 1], 1)} Nm.`, concept: "Polynomial features (degree 2) add squared and interaction terms so a linear model can bend.", howToRead: "Compare the two curves with the dot cloud; the better curve passes through the middle of the dots.", why: "Explains why polynomial regression beat the linear model.", technical: "make_pipeline(PolynomialFeatures(degree=2, include_bias=False), LinearRegression()); curves = predict on an 80-point rpm grid." }}>
          <ZoomScatter height={420} xLabel="Rotational speed [rpm]" yLabel="Torque [Nm]" series={[{ name: "Dataset records (sample)", color: "#B9C6DA", size: 10, data: dataPts }, { name: "Polynomial (degree 2)", color: C.brand, line: true, hideDots: true, strokeWidth: 3.5, data: grid.map((g, i) => ({ x: g, y: poly[i] })) }, { name: "Linear", color: C.bad, line: true, hideDots: true, dashed: true, strokeWidth: 2.5, data: grid.map((g, i) => ({ x: g, y: lin[i] })) }]} />
        </ChartCard>
        <ChartCard title="Lasso vs Ridge coefficients" kind="notebook" fileName="lasso_ridge_coefficients" csv={coefs} subtitle="Coefficients on standardised inputs (per 1 standard deviation)."
          explain={{ represents: "How strongly each input moves predicted torque in the regularised linear models.", axes: "Y: input feature. X: coefficient [Nm per SD of the feature].", patterns: `Lasso sets ${d.lasso_zero_coefficients} coefficient(s) exactly to zero.`, meaning: `${sortBy(coefs.map((c) => ({ f: c.Feature, v: Math.abs(c.Ridge) })), "v")[0].f} has by far the biggest coefficient (${fmt(sortBy(coefs.map((c) => ({ f: c.Feature, v: Math.abs(c.Ridge) })), "v")[0].v, 2)} Nm/SD); the smallest is ${fmt(sortBy(coefs.map((c) => ({ f: c.Feature, v: Math.abs(c.Ridge) })), "v", false)[0].v, 2)} Nm/SD.`, limits: "These are linear coefficients; they cannot show the non-linear effect captured by the polynomial model.",
            insight: `Largest effect: ${sortBy(coefs.map((c) => ({ f: c.Feature, v: Math.abs(c.Ridge) })), "v")[0].f} (Ridge coefficient ${fmt(coefs.find((c) => c.Feature === sortBy(coefs.map((x) => ({ f: x.Feature, v: Math.abs(x.Ridge) })), "v")[0].f)?.Ridge, 2)}).`, concept: "L1 (Lasso) can zero out coefficients; L2 (Ridge) shrinks them.", howToRead: "Bars to the left = higher input lowers torque; right = raises it.", why: "Interpretable drivers of torque.", technical: "lasso_model.named_steps['lasso'].coef_, ridge_model.named_steps['ridge'].coef_ with alpha 0.1 and 1.0." }}>
          <Bars horizontal data={coefs.map((c) => ({ name: c.Feature, Lasso: c.Lasso, Ridge: c.Ridge }))} xKey="name" height={300} yWidth={170} xLabel="Coefficient [Nm per SD]" domain={["auto", "auto"]} series={[{ key: "Lasso", name: "Lasso (L1)", color: C.ok }, { key: "Ridge", name: "Ridge (L2)", color: C.warn }]} valueFmt={(v) => v.toFixed(3)} />
        </ChartCard>
      </div>
      <Note>Training, cross-validation and test metrics for regression are compared on the Model Lab page.</Note>
    </div>
  );
}
