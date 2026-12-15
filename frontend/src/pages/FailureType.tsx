import { useState } from "react";
import { ShieldAlert } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { DEFAULTS, FormValues, MachineForm, parseForm } from "../components/MachineForm";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, Segmented, SortTable } from "../components/ui";
import { Bars } from "../charts/Bars";
import { Heatmap } from "../charts/Heatmap";
import { fmt, pct } from "../charts/theme";
import { FAILURE_COLORS } from "../utils";

export default function FailureType() {
  const [values, setValues] = useState<FormValues>({ ...DEFAULTS, type: "H", air: "300", process: "309", rpm: "1300", torque: "65", wear: "220" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Any>(null);
  const [apiErr, setApiErr] = useState<Error | null>(null);
  const [log, setLog] = useState<"linear" | "log">("log");
  const cls = useApi(() => api.classification(), []);
  const submit = async () => {
    const p = parseForm(values, ["type", "air", "process", "rpm", "torque", "wear"]); setErrors(p.errors); setApiErr(null);
    if (!p.ok) return; setBusy(true);
    try { setRes(await api.predictFailureType({ machine_type: values.type, air_temperature: p.num.air, process_temperature: p.num.process, rotational_speed: p.num.rpm, torque: p.num.torque, tool_wear: p.num.wear })); }
    catch (e) { setApiErr(e as Error); setRes(null); } finally { setBusy(false); }
  };
  if (cls.error) return <ErrorBox error={cls.error} onRetry={cls.reload} />;
  if (!cls.data) return <Loading />;
  const mc = cls.data.multiclass, labels: string[] = mc.labels, cmx: number[][] = mc.confusion_matrix;
  const dist = labels.map((l) => ({ cls: l, all: mc.distribution_all[l] ?? 0, test: mc.distribution_test[l] ?? 0 }));
  const reportRows = labels.map((l) => ({ cls: l, precision: mc.report[l].precision, recall: mc.report[l].recall, f1: mc.report[l]["f1-score"], support: mc.report[l].support }));
  const rare = dist.filter((d) => d.all > 0).sort((a, b) => a.all - b.all)[0];
  const zeroF1 = reportRows.filter((r) => r.f1 === 0 && r.support > 0).map((r) => r.cls);
  const bestC = [...reportRows].filter((r) => r.support > 0 && r.cls !== "No Failure").sort((a, b) => b.f1 - a.f1)[0];
  const rowTotals = cmx.map((r) => r.reduce((a, b) => a + b, 0));
  const noFailIdx = labels.indexOf("No Failure");
  const missed = noFailIdx >= 0 ? rowTotals.reduce((a, t, i) => (i === noFailIdx ? a : a + (t - cmx[i][i]) - 0), 0) : 0;
  void missed;
  const failTotal = rowTotals.reduce((a, t, i) => (i === noFailIdx ? a : a + t), 0);
  const failCaught = cmx.reduce((a, r, i) => (i === noFailIdx ? a : a + r.reduce((s, v, j) => (j === noFailIdx ? s : s + v), 0)), 0);

  return (
    <div className="space-y-6">
      <PageHeader icon={<ShieldAlert size={22} />} title="Failure Type Classification" subtitle="Multiclass Random Forest (multi_model) from your notebook predicts which recorded failure category a machine state resembles. Predictions are model outputs, not guaranteed diagnoses." />
      <Note tone="warn" title="How the classes are built (exact notebook logic)">No failure → <b>No Failure</b>. Failed with exactly one flag → that type (Tool Wear, Heat Dissipation, Power Failure, Overstrain). Failed with several flags → <b>Multiple Failures</b>. Failed with no flag → <b>Unknown Failure</b>. {mc.no_failure_records_with_flag} records have a failure flag but Machine failure = 0 (all RNF), so <b>“Random Failure” has no examples</b> and does not appear as a class — the notebook produces {labels.length} classes, not 8.</Note>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <MachineForm values={values} setValues={setValues} fields={["type", "air", "process", "rpm", "torque", "wear"]} errors={errors} onSubmit={submit} busy={busy} submitLabel="Classify failure type" />
        <div className="space-y-4">
          {apiErr && <ErrorBox error={apiErr} />}
          {!res && !apiErr && <div className="card flex min-h-[260px] items-center justify-center p-8 text-center text-sm text-muted">Press <b className="mx-1 text-ink">Classify failure type</b> to run the multiclass model.</div>}
          {res && (<>
            <div className="card p-5">
              <div className="text-xs font-semibold uppercase tracking-wider text-muted">Predicted category</div>
              <div className="mt-1 flex items-center gap-3"><span className="h-4 w-4 rounded-full" style={{ background: FAILURE_COLORS[res.prediction] }} /><span className="text-3xl font-extrabold text-navy-900">{res.prediction}</span></div>
              <p className="mt-2 text-sm text-muted">{res.caution}</p>
              {res.predicted_class_test_f1 !== null && res.predicted_class_test_f1 !== undefined && <p className="mt-2 text-sm text-ink">On the test set this class had F1 = <b>{fmt(res.predicted_class_test_f1, 2)}</b> from only <b>{res.predicted_class_test_support}</b> test examples.</p>}
            </div>
            {res.warnings.length > 0 && <Note tone="warn">{res.warnings.map((w: string, i: number) => <div key={i}>{w}</div>)}</Note>}
            <ChartCard title="Class scores for this input" kind="live" fileName="failure_type_scores" csv={res.scores} subtitle="Share of trees voting for each class — not calibrated probabilities."
              explain={{ represents: "How strongly the multiclass forest favours each category for the values you entered.", axes: "Y-axis: failure category. X-axis: score (vote share 0–1).", patterns: `${res.scores[0].class} leads with ${pct(res.scores[0].score, 0)}; the runner-up is ${res.scores[1].class} at ${pct(res.scores[1].score, 0)}.`, meaning: "A narrow margin between categories means the model is unsure and an engineer should inspect.", limits: res.score_note,
                insight: `Margin between the top two classes is ${pct(res.scores[0].score - res.scores[1].score, 0)}.`, concept: "A Random Forest classifies by majority vote of many decision trees.", howToRead: "The longest bar is the prediction. Several similar bars = ambiguous input.", why: "Shows uncertainty that a single label would hide.", technical: "multi_model.predict_proba on the 7 model features." }}>
              <Bars horizontal data={[...res.scores].reverse()} xKey="class" series={[{ key: "score", name: "Score", color: "#3678F6" }]} height={300} xLabel="Class score (vote share)" domain={[0, 1]} yWidth={140} cellColor={(r) => FAILURE_COLORS[r.class]} valueFmt={(v) => v.toFixed(3)} />
            </ChartCard></>)}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Macro F1 (test)" value={fmt(mc.macro_f1, 4)} sub="Average F1 over all classes, equal weight" tone="cyan" hint="Macro F1 treats rare and common classes equally" />
        <MetricCard label="Classes in the notebook" value={String(labels.length)} sub={labels.length === 7 ? "Random Failure has no examples" : undefined} />
        <MetricCard label="Failures that kept a failure label" value={failTotal ? `${((failCaught / failTotal) * 100).toFixed(0)}%` : "–"} sub={`${failCaught} of ${failTotal} test failures not labelled “No Failure”`} tone="ok" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Class distribution" kind="eda" fileName="failure_type_distribution" csv={dist} subtitle="Records per class in the full dataset and in the test split."
          controls={<Segmented value={log} onChange={setLog} label="Scale" options={[{ value: "log", label: "Log scale" }, { value: "linear", label: "Linear" }]} />}
          explain={{ represents: "How many records belong to each failure category (target built by the notebook).", axes: "X-axis: failure category. Y-axis: number of records (log scale by default so small classes are visible).", patterns: `${rare.cls} is the rarest class with ${rare.all} records (${rare.test} in the test split); No Failure has ${mc.distribution_all["No Failure"]}.`, meaning: "Very rare classes cannot be learned reliably, so failure-type predictions for them deserve extra caution.", limits: "The notebook keeps rare classes and reports them rather than dropping them.",
            insight: `Imbalance is extreme: ${mc.distribution_all["No Failure"]} No Failure records versus only ${rare.all} ${rare.cls} records.`, concept: "Imbalanced multiclass learning: rare classes provide few examples to learn from.", howToRead: "On a log scale each gridline is ten times the previous one.", why: "Explains why some classes get F1 = 0 in the report.", technical: "y_multi.value_counts() and y_multi_test.value_counts()." }}>
          <Bars data={dist} xKey="cls" height={320} angle={25} xLabel="Failure category" yLabel="Records" scale={log === "log" ? "log" : "linear"} domain={log === "log" ? [1, "auto"] : [0, "auto"]}
            series={[{ key: "all", name: "Full dataset", color: "#3678F6" }, { key: "test", name: "Test split", color: "#32C5E9" }]} valueFmt={(v) => v.toLocaleString()} />
        </ChartCard>

        <ChartCard title="Multiclass confusion matrix (test set)" kind="test" fileName="multiclass_confusion" csv={labels.flatMap((a, i) => labels.map((b, j) => ({ actual: a, predicted: b, count: cmx[i][j] })))} subtitle="Rows = actual class, columns = predicted class. Colour = share of each actual class."
          explain={{ represents: "For each real failure type, which category the model predicted.", axes: "Rows: actual class. Columns: predicted class. Cell: number of test records (and % of that row).", patterns: zeroF1.length ? `The model never correctly predicts: ${zeroF1.join(", ")} (F1 = 0).` : "Every class with test examples is predicted at least once.", meaning: "Off-diagonal cells show confusions; a failure predicted as ‘No Failure’ is a missed failure.", limits: "Test counts for rare classes are tiny (a handful of records), so percentages swing wildly.",
            insight: `${failCaught} of ${failTotal} test failures were assigned some failure label rather than “No Failure”; best-performing failure class: ${bestC?.cls} (F1 ${fmt(bestC?.f1, 2)}).`, concept: "A confusion matrix tabulates actual vs predicted labels.", howToRead: "Strong diagonal = good. Look along a row to see where that class’s errors go.", why: "Shows which failure types the model mixes up.", technical: "confusion_matrix(y_multi_test, y_multi_pred, labels=sorted classes)." }}>
          <Heatmap rows={labels} cols={labels} values={cmx} colorBy="row" xTitle="Predicted failure type" yTitle="Actual failure type" cell={58} sub={(_, r, c) => (rowTotals[r] ? `${((cmx[r][c] / rowTotals[r]) * 100).toFixed(0)}%` : "")} />
        </ChartCard>
      </div>

      <ChartCard title="Classification report (per class, test set)" kind="test" fileName="multiclass_report" csv={reportRows} subtitle="Precision, recall, F1 and number of test examples for every class."
        explain={{ represents: "Per-class quality of the multiclass model.", axes: "Table rows are classes; columns are precision, recall, F1 and support (test examples).", patterns: zeroF1.length ? `${zeroF1.join(", ")} score F1 = 0 despite having test examples.` : "No class with test examples scored zero.", meaning: "Macro F1 averages classes equally, so one failing rare class pulls it down even if overall accuracy is high.", limits: "Metrics on classes with < 10 test examples are unstable.",
          insight: `Macro F1 = ${fmt(mc.macro_f1, 4)}; ${bestC?.cls} is the best failure class (F1 ${fmt(bestC?.f1, 2)}, ${bestC?.support} test examples).`, concept: "Precision, recall and F1 computed one-vs-rest for each class.", howToRead: "Sort by F1 to find the weakest classes; compare with ‘support’ to judge reliability.", why: "Maintenance teams need to know which failure types the model can actually recognise.", technical: "classification_report(y_multi_test, y_multi_pred, labels, zero_division=0)." }}>
        <SortTable rowKey="cls" defaultSort="support" columns={[{ key: "cls", label: "Class" }, { key: "precision", label: "Precision", fmt: (v) => fmt(v, 3) }, { key: "recall", label: "Recall", fmt: (v) => fmt(v, 3) }, { key: "f1", label: "F1", fmt: (v) => fmt(v, 3) }, { key: "support", label: "Test examples" }]} rows={reportRows} />
      </ChartCard>
    </div>
  );
}
