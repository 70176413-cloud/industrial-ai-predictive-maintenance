import { useState } from "react";
import { Activity, AlertTriangle } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { DEFAULTS, FormValues, MachineForm, parseForm } from "../components/MachineForm";
import { ErrorBox, MetricCard, Note, PageHeader, SelectField } from "../components/ui";
import { C, fmt, pct } from "../charts/theme";

function Gauge({ score }: { score: number }) {
  const R = 90, cx = 120, cy = 120;
  const pt = (t: number, r = R) => { const a = Math.PI * (1 - t); return [cx + r * Math.cos(a), cy - r * Math.sin(a)]; };
  const arc = (a: number, b: number, col: string) => { const [x1, y1] = pt(a), [x2, y2] = pt(b); return <path d={`M${x1},${y1} A${R},${R} 0 0 1 ${x2},${y2}`} stroke={col} strokeWidth={16} fill="none" strokeLinecap="butt" />; };
  const [nx, ny] = pt(Math.min(Math.max(score, 0), 1), R - 22);
  return (
    <svg viewBox="0 0 240 150" className="mx-auto w-full max-w-sm" role="img" aria-label={`Estimated failure score ${pct(score)}`}>
      {arc(0, 0.2, C.ok)}{arc(0.2, 0.5, C.warn)}{arc(0.5, 1, C.bad)}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke={C.navy} strokeWidth={4} strokeLinecap="round" /><circle cx={cx} cy={cy} r={8} fill={C.navy} />
      <text x={cx} y={cy + 30} textAnchor="middle" fontSize={26} fontWeight={800} fill={C.navy}>{pct(score, 1)}</text>
      <text x={cx - R} y={cy + 14} textAnchor="middle" fontSize={10} fill="#46556B">0%</text><text x={cx + R} y={cy + 14} textAnchor="middle" fontSize={10} fill="#46556B">100%</text>
    </svg>
  );
}

export default function PredictFailure() {
  const [values, setValues] = useState<FormValues>(DEFAULTS);
  const [model, setModel] = useState("Random Forest");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Any>(null);
  const [apiErr, setApiErr] = useState<Error | null>(null);
  const cls = useApi(() => api.classification(), []);

  const submit = async () => {
    const p = parseForm(values, ["type", "air", "process", "rpm", "torque", "wear"]);
    setErrors(p.errors); setApiErr(null);
    if (!p.ok) return;
    setBusy(true);
    try {
      setRes(await api.predictFailure({ machine_type: values.type, air_temperature: p.num.air, process_temperature: p.num.process, rotational_speed: p.num.rpm, torque: p.num.torque, tool_wear: p.num.wear, model }));
    } catch (e) { setApiErr(e as Error); setRes(null); } finally { setBusy(false); }
  };
  const fail = res?.prediction === 1;
  const models: string[] = cls.data?.models ?? ["Random Forest"];

  return (
    <div className="space-y-6">
      <PageHeader icon={<Activity size={22} />} title="Machine Failure Prediction" subtitle="Enter operating conditions and the notebook’s fitted classifier predicts whether this state looks like a failure. Failure flags are never used as inputs." />
      <Note tone="info" title="Which model runs?">The default is the notebook’s <b>Random Forest</b> (<code>forest_model</code>), the best classifier by cross-validation. You can switch to any other fitted classifier from the notebook to compare.</Note>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <MachineForm values={values} setValues={setValues} fields={["type", "air", "process", "rpm", "torque", "wear"]} errors={errors} onSubmit={submit} busy={busy} submitLabel="Predict failure">
          <div className="mt-4"><SelectField label="Classifier" value={model} onChange={setModel} options={models.map((m) => ({ value: m, label: m }))} hint="All options are fitted models exported from your notebook." /></div>
        </MachineForm>
        <div className="space-y-4">
          {apiErr && <ErrorBox error={apiErr} />}
          {!res && !apiErr && <div className="card flex min-h-[300px] items-center justify-center p-8 text-center text-sm text-muted">Fill in the form and press <b className="mx-1 text-ink">Predict failure</b> to see the model’s result.</div>}
          {res && (
            <>
              <div className={`card overflow-hidden border-2 ${fail ? "border-bad/50" : "border-ok/50"}`}>
                <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-white ${fail ? "bg-gradient-to-r from-bad to-[#b93a44]" : "bg-gradient-to-r from-ok to-[#0f7f53]"}`}>
                  <div><div className="text-xs font-semibold uppercase tracking-wider opacity-90">Prediction · {res.model}</div><div className="text-3xl font-extrabold">{res.label}</div></div>
                  <div className="rounded-xl bg-white/20 px-3 py-1.5 text-sm font-bold">{res.risk_band}</div>
                </div>
                <div className="p-5 text-sm leading-relaxed text-ink">{res.interpretation}</div>
              </div>
              {res.warnings.length > 0 && <Note tone="warn" title="Input warnings">{res.warnings.map((w: string, i: number) => <div key={i}><AlertTriangle size={12} className="mr-1 inline" />{w}</div>)}</Note>}
              {res.score !== null ? (
                <ChartCard title="Estimated failure score" kind="live" fileName="failure_score" csv={[{ ...res.input_summary, model: res.model, estimated_score: res.score, prediction: res.label }]} subtitle="An estimated model score — not a calibrated real-world probability."
                  explain={{ represents: "The model’s score for the ‘failure’ class for the values you entered.", axes: "Half-circle dial from 0% to 100%; green < 20%, amber 20–50%, red ≥ 50%. The bands are presentation guides, not part of the notebook.", patterns: `The needle sits at ${pct(res.score)}, which the app labels “${res.risk_band}”.`, meaning: "A higher score means this input looks more like past failures; it is not the chance that this machine will fail.", limits: res.score_note,
                    insight: `${res.model} scores this input ${pct(res.score)} and predicts “${res.label}”. On the test set this model had precision ${fmt(res.model_test_performance.precision, 2)} and recall ${fmt(res.model_test_performance.recall, 2)}.`,
                    concept: "Class-weighted models over-emphasise the rare failure class, so their scores are not true probabilities.", howToRead: "Read the number under the needle, then the colour band it falls into.", why: "Risk bands help triage which machines to inspect first.", technical: `Score = predict_proba[:,1] of ${res.model}; class predicted using the model’s own 0.5 decision rule.` }}>
                  <Gauge score={res.score} />
                </ChartCard>
              ) : <Note tone="info">{res.score_note}</Note>}
              <div className="grid gap-4 sm:grid-cols-3">
                <MetricCard label="Test precision" value={fmt(res.model_test_performance.precision, 3)} hint="Share of this model's failure alarms that were real (held-out test set)" />
                <MetricCard label="Test recall" value={fmt(res.model_test_performance.recall, 3)} hint="Share of real failures this model caught (held-out test set)" tone="ok" />
                <MetricCard label="Test F1" value={fmt(res.model_test_performance.f1, 3)} tone="cyan" />
              </div>
              <div className="card p-5">
                <h3 className="mb-2 text-sm font-bold text-navy-900">Input summary</h3>
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">{Object.entries(res.input_summary).map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-100 py-1"><dt className="text-muted">{k}</dt><dd className="font-semibold text-ink">{String(v)}</dd></div>)}</dl>
                <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-navy-900">Exact model input vector (feature order)</summary>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">{Object.entries(res.encoded_features).map(([k, v]) => <div key={k} className="flex justify-between border-b border-slate-100 py-1"><dt className="text-muted">{k}</dt><dd className="font-mono text-xs font-semibold text-ink">{String(v)}</dd></div>)}</dl></details>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
