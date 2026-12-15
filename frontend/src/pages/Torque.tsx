import { useMemo, useState } from "react";
import { Gauge } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { DEFAULTS, FormValues, MachineForm, parseForm } from "../components/MachineForm";
import { ErrorBox, Loading, MetricCard, Note, PageHeader } from "../components/ui";
import { Bars } from "../charts/Bars";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, fmt } from "../charts/theme";
import { modelShort } from "../utils";

export default function Torque() {
  const [values, setValues] = useState<FormValues>(DEFAULTS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Any>(null);
  const [apiErr, setApiErr] = useState<Error | null>(null);
  const reg = useApi(() => api.regression(), []);
  const submit = async () => {
    const p = parseForm(values, ["air", "process", "rpm", "wear"]); setErrors(p.errors); setApiErr(null);
    if (!p.ok) return; setBusy(true);
    try { setRes(await api.predictTorque({ air_temperature: p.num.air, process_temperature: p.num.process, rotational_speed: p.num.rpm, tool_wear: p.num.wear })); }
    catch (e) { setApiErr(e as Error); setRes(null); } finally { setBusy(false); }
  };
  const pts = useMemo(() => {
    if (!reg.data) return null;
    const a: number[] = reg.data.extra.actual, p: number[] = reg.data.detail["Polynomial Regression"].predicted;
    return a.map((x, i) => ({ x, y: p[i] }));
  }, [reg.data]);
  if (reg.error) return <ErrorBox error={reg.error} onRetry={reg.reload} />;
  if (!reg.data || !pts) return <Loading />;
  const ev = reg.data.evaluation.find((r: Any) => r.model === "Polynomial Regression");
  const lo = Math.min(...pts.map((p) => Math.min(p.x, p.y))), hi = Math.max(...pts.map((p) => Math.max(p.x, p.y)));
  const resid = pts.map((p) => p.x - p.y);
  const over = pts.filter((p) => Math.abs(p.x - p.y) > 2 * ev.rmse).length;
  const hiErr = [...reg.data.detail["Polynomial Regression"].error_by_range].filter((r: Any) => r.mae !== null).sort((a: Any, b: Any) => b.mae - a.mae)[0];
  void resid;
  return (
    <div className="space-y-6">
      <PageHeader icon={<Gauge size={22} />} title="Torque Estimation" subtitle="The notebook’s Polynomial Regression pipeline (poly_model, degree 2) estimates torque from air temperature, process temperature, rotational speed and tool wear. Torque is never used as an input to predict itself." />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <MachineForm values={values} setValues={setValues} fields={["air", "process", "rpm", "wear"]} errors={errors} onSubmit={submit} busy={busy} submitLabel="Estimate torque" />
        <div className="space-y-4">
          {apiErr && <ErrorBox error={apiErr} />}
          {!res && !apiErr && <div className="card flex min-h-[240px] items-center justify-center p-8 text-center text-sm text-muted">Press <b className="mx-1 text-ink">Estimate torque</b> to run the polynomial model.</div>}
          {res && (<>
            <div className="card overflow-hidden"><div className="bg-gradient-to-r from-navy-900 to-brand px-5 py-5 text-white">
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-100">Estimated torque · {res.model}</div>
              <div className="mt-1 text-5xl font-black">{res.predicted_torque.toFixed(2)} <span className="text-xl font-semibold text-blue-100">Nm</span></div></div>
              <p className="p-5 text-sm leading-relaxed text-ink">{res.typical_error_note} Treat this as an estimate with that typical error, not an exact measurement.</p></div>
            {res.warnings.length > 0 && <Note tone="warn">{res.warnings.map((w: string, i: number) => <div key={i}>{w}</div>)}</Note>}
            <ChartCard title="Same input, all four regression models" kind="live" fileName="torque_all_models" csv={Object.entries(res.all_models).map(([model, torque]) => ({ model, predicted_torque_Nm: torque }))} subtitle="Every regression model from the notebook applied to your inputs."
              explain={{ represents: "Predicted torque from Linear, Polynomial, Lasso and Ridge regression for your input.", axes: "X-axis: model. Y-axis: predicted torque in Nm.", patterns: `Predictions range from ${fmt(Math.min(...(Object.values(res.all_models) as number[])), 1)} to ${fmt(Math.max(...(Object.values(res.all_models) as number[])), 1)} Nm.`, meaning: "If models disagree strongly, the input sits in a region where the relationship is hard to model.", limits: "Linear, Lasso and Ridge are near-identical; only the polynomial model adds non-linear terms.",
                insight: `The polynomial estimate (${res.predicted_torque.toFixed(1)} Nm) differs from linear regression by ${Math.abs(res.predicted_torque - res.all_models["Linear Regression"]).toFixed(1)} Nm.`, concept: "Different regression models encode different assumptions about the input–output relationship.", howToRead: "Bars of similar height = agreement.", why: "A quick sanity check of the estimate.", technical: "model.predict on [air, process, rpm, wear] in the notebook’s exact feature order." }}>
              <Bars data={Object.entries(res.all_models).map(([m, v]) => ({ name: modelShort(m), torque: v }))} xKey="name" height={260} xLabel="Model" yLabel="Predicted torque [Nm]" series={[{ key: "torque", name: "Predicted torque [Nm]", color: C.brand }]} valueFmt={(v) => `${v.toFixed(2)} Nm`} />
            </ChartCard></>)}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="R² (test)" value={fmt(ev.r2, 4)} sub="Share of torque variance explained" tone="cyan" /><MetricCard label="RMSE (test)" value={`${fmt(ev.rmse, 3)} Nm`} sub="Typical error, large misses weighted" /><MetricCard label="MAE (test)" value={`${fmt(ev.mae, 3)} Nm`} sub="Average absolute error" tone="ok" />
      </div>
      <ChartCard title="Actual vs predicted torque — Polynomial Regression (test set)" kind="test" fileName="torque_actual_vs_predicted" csv={pts.map((p) => ({ actual_torque: p.x, predicted_torque: p.y }))} subtitle={`${pts.length.toLocaleString()} held-out machines the model never saw during training.`}
        explain={{ represents: "Each dot is a test machine: its real torque against the model’s prediction.", axes: "X-axis: actual torque [Nm]. Y-axis: predicted torque [Nm]. Dashed line: perfect predictions (y = x).", patterns: `Dots follow the dashed line but spread by roughly ±${fmt(ev.rmse, 1)} Nm; ${over} points (${((over / pts.length) * 100).toFixed(1)}%) miss by more than 2×RMSE.`, meaning: "Torque can be estimated reasonably from other signals, but not precisely enough to replace a torque sensor.", limits: `R² = ${fmt(ev.r2, 3)} leaves ${((1 - ev.r2) * 100).toFixed(0)}% of torque variation unexplained.${hiErr ? ` Errors are largest for torque in the ${hiErr.range} Nm range (MAE ${fmt(hiErr.mae, 1)} Nm).` : ""}`,
          insight: `R² = ${fmt(ev.r2, 3)}, RMSE = ${fmt(ev.rmse, 2)} Nm, MAE = ${fmt(ev.mae, 2)} Nm on the test set.`, concept: "R² is the fraction of variation the model explains (1 = perfect, 0 = no better than the average).", howToRead: "Points on the dashed line are perfect; points above it are over-predictions, below it under-predictions.", why: "Shows trust limits before using estimates operationally.", technical: "poly_model = make_pipeline(PolynomialFeatures(2, include_bias=False), LinearRegression()), fitted on 8,000 rows." }}>
        <ZoomScatter height={420} xLabel="Actual torque [Nm]" yLabel="Predicted torque [Nm]" xDomain={[lo - 1, hi + 1]} yDomain={[lo - 1, hi + 1]}
          series={[{ name: "Test machines", color: C.brand, data: pts, size: 14 }, { name: "Perfect prediction (y = x)", color: C.bad, data: [{ x: lo, y: lo }, { x: hi, y: hi }], line: true, dashed: true, hideDots: true }]} />
      </ChartCard>
    </div>
  );
}
