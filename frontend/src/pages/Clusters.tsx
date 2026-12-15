import { useState } from "react";
import { Network } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, SelectField } from "../components/ui";
import { Bars } from "../charts/Bars";
import { Donut } from "../charts/Donut";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, CLUSTER_COLORS, fmt, pct } from "../charts/theme";

const AX: Record<string, string> = { pc1: "PC1", pc2: "PC2", air: "Air temperature [K]", process: "Process temperature [K]", rpm: "Rotational speed [rpm]", torque: "Torque [Nm]", wear: "Tool wear [min]" };
const short = (f: string) => f.replace(" [K]", "").replace(" [rpm]", "").replace(" [Nm]", "").replace(" [min]", "");

export default function Clusters() {
  const q = useApi(() => api.clusters(), []);
  const [sel, setSel] = useState(0);
  const [ax, setAx] = useState("rpm"), [ay, setAy] = useState("torque");
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading />;
  const c = q.data, K: number = c.k, ks = Array.from({ length: K }, (_, i) => i);
  const sum: Any[] = c.summary, pts: Any[] = c.points_sample, std: Any[] = c.centroids_standardized, orig: Any[] = c.centroids_original_units;
  const total = sum.reduce((a, s) => a + s.Records, 0), overall = sum.reduce((a, s) => a + s.Records * s.Failure_Rate, 0) / total;
  const feats = Object.keys(std[0]);
  const s = sum[sel], ratio = s.Failure_Rate / overall;
  const traits = feats.filter((f) => !f.startsWith("Type_")).map((f) => ({ f, z: std[sel][f] })).filter((t) => Math.abs(t.z) >= 0.4).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const typeLine = feats.filter((f) => f.startsWith("Type_")).map((f) => `${f.replace("Type_", "type ")}: ${pct(c.profile_means.find((r: Any) => r.Cluster === sel)[f], 0)}`).join(", ");
  const profRows = feats.map((f) => { const r: Any = { feature: short(f) }; ks.forEach((k) => (r[`Cluster ${k}`] = std[k][f])); return r; });
  const el = c.elbow, drops = el.inertia.slice(1).map((v: number, i: number) => el.inertia[i] - v), slow = drops.findIndex((d: number, i: number) => i > 0 && d < drops[i - 1] * 0.6) + 2;
  const val = (p: Any, k: string) => p[k];
  const byCluster = ks.map((k) => ({ name: `Cluster ${k}`, color: CLUSTER_COLORS[k], data: pts.filter((p) => p.cluster === k).map((p) => ({ x: val(p, ax === "pc1" ? "pc1" : ax), y: val(p, ay === "pc1" ? "pc1" : ay), failure: p.failure })) }));
  const opts = Object.entries(AX).map(([v, l]) => ({ value: v, label: l }));
  const fail = pts.filter((p) => p.failure === 1).map((p) => ({ x: p[ax], y: p[ay], failure: 1 }));
  const dist = sum.map((r) => ({ name: `Cluster ${r.Cluster}`, value: r.Records }));
  const maxFr = [...sum].sort((a, b) => b.Failure_Rate - a.Failure_Rate)[0], minFr = [...sum].sort((a, b) => a.Failure_Rate - b.Failure_Rate)[0];
  const origRows = ks.map((k) => ({ cluster: `Cluster ${k}`, ...Object.fromEntries(Object.entries(orig[k]).filter(([f]) => !f.startsWith("Type_")).map(([f, v]) => [f, +(v as number).toFixed(2)])) }));

  return (
    <div className="space-y-6">
      <PageHeader icon={<Network size={22} />} title="K-Means Cluster Analytics" subtitle={`Machines grouped by operating conditions into ${K} clusters (no failure labels used). Clusters describe similar operating patterns and do not prove a machine will fail.`} />
      <Note tone="warn" title="Read this first">Cluster numbers are <b>not</b> failure categories. K-Means only sees the 7 scaled inputs; failure rates per cluster are shown afterwards for context. k = {K} is an illustrative choice in the notebook.</Note>
      <div className="card p-5">
        <div className="grid gap-4 md:grid-cols-[260px_1fr]">
          <SelectField label="Inspect a cluster" value={String(sel)} onChange={(v) => setSel(+v)} options={ks.map((k) => ({ value: String(k), label: `Cluster ${k}` }))} />
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard label="Records (train)" value={s.Records.toLocaleString()} sub={`${pct(s.Records / total, 1)} of training data · ${c.test_sizes[sel]} in test`} />
            <MetricCard label="Failure rate" value={pct(s.Failure_Rate, 2)} sub={`${ratio.toFixed(2)}× the ${pct(overall, 2)} average`} tone={ratio > 1.3 ? "bad" : "ok"} />
            <MetricCard label="Clusters (k)" value={String(K)} tone="cyan" /><MetricCard label="Silhouette (train)" value={fmt(c.silhouette_train, 3)} sub="0 = overlapping, 1 = well separated" tone="warn" />
          </div>
        </div>
        <div className="mt-4 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-ink"><b>Cluster {sel} profile (computed from its centroid):</b>{" "}
          {traits.length ? traits.map((t) => `${t.z > 0 ? "higher" : "lower"} ${short(t.f).toLowerCase()} (${t.z > 0 ? "+" : ""}${t.z.toFixed(2)} SD)`).join(", ") : "close to the dataset average on every numeric feature"}. Machine-type mix — {typeLine}. Failure rate {pct(s.Failure_Rate, 2)} versus {pct(overall, 2)} overall.</div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Interactive cluster scatter" kind="derived" fileName="cluster_scatter" csv={pts} className="xl:col-span-2" subtitle="Pick any two axes; the inspected cluster is drawn larger, failures are red rings on top."
          controls={<><div className="w-52"><SelectField label="X axis" value={ax} onChange={setAx} options={opts} /></div><div className="w-52"><SelectField label="Y axis" value={ay} onChange={setAy} options={opts} /></div></>}
          explain={{ represents: "Training records coloured by K-Means cluster, on axes you choose.", axes: `X: ${AX[ax]}. Y: ${AX[ay]}.`, patterns: `Failure points in the sample per cluster: ${ks.map((k) => `C${k} ${pts.filter((p) => p.cluster === k && p.failure).length}`).join(", ")}.`, meaning: ks.every((k) => pts.some((p) => p.cluster === k && p.failure)) ? "Every cluster contains failures, so failures are not confined to one operating mode." : "Some clusters contain no sampled failures.", limits: `Display sample (${c.points_note}); failures are over-represented in the sample.`,
            insight: `Failure rates are ${pct(minFr.Failure_Rate, 1)} (cluster ${minFr.Cluster}) to ${pct(maxFr.Failure_Rate, 1)} (cluster ${maxFr.Cluster}), a ${(maxFr.Failure_Rate / minFr.Failure_Rate).toFixed(1)}× spread.`, concept: "K-Means assigns each point to the nearest of k centroids.", howToRead: "Change axes to see which variables separate the colours. Zoom into dense areas.", why: "Finds typical operating regimes for threshold setting.", technical: "train_clusters = kmeans_model.fit_predict(X_train_scaled); plotted in original units." }}>
          <ZoomScatter height={440} xLabel={AX[ax]} yLabel={AX[ay]} extra={(p) => [p.failure ? "Failure record" : "Normal record"]}
            series={[...byCluster.map((b, k) => ({ name: b.name, color: b.color, size: k === sel ? 40 : 14, data: b.data })), { name: "Failure records", color: C.bad, size: 55, data: fail }]} />
        </ChartCard>
        <ChartCard title="Cluster distribution" kind="notebook" fileName="cluster_distribution" csv={sum} subtitle="Share of the 8,000 training records in each cluster."
          explain={{ represents: "How the training machines divide among clusters.", axes: "Slice size = number of records.", patterns: `Sizes: ${sum.map((r) => `C${r.Cluster} ${r.Records}`).join(", ")}.`, meaning: `Smallest cluster holds ${pct(Math.min(...sum.map((r) => r.Records)) / total, 0)} and the largest ${pct(Math.max(...sum.map((r) => r.Records)) / total, 0)} of the data.`, limits: "Balanced size does not mean meaningful separation (silhouette " + fmt(c.silhouette_train, 2) + ").",
            insight: `Largest cluster: ${[...sum].sort((a, b) => b.Records - a.Records)[0].Cluster} with ${pct([...sum].sort((a, b) => b.Records - a.Records)[0].Records / total, 1)} of records.`, concept: "Cluster size reflects how common an operating mode is.", howToRead: "Hover a slice for its count and share.", why: "Tiny clusters can indicate outliers.", technical: "cluster_summary from the notebook (train split)." }}>
          <Donut data={dist} colors={CLUSTER_COLORS} />
        </ChartCard>
        <ChartCard title="Cluster size and failure-rate comparison" kind="notebook" fileName="cluster_failure_rates" csv={sum} subtitle="Failure rate of each cluster against the overall training rate."
          explain={{ represents: "Whether some clusters contain proportionally more failures.", axes: "X: cluster (plus overall). Y: failure rate.", patterns: `Cluster ${maxFr.Cluster} has the highest rate (${pct(maxFr.Failure_Rate, 2)}) versus overall ${pct(overall, 2)}.`, meaning: `Being in cluster ${maxFr.Cluster} raises the failure rate ${(maxFr.Failure_Rate / overall).toFixed(1)}× — informative, but most machines there still do not fail.`, limits: "Rates come from a few dozen failures per cluster; differences may be partly chance.",
            insight: `${sum.map((r) => `C${r.Cluster}: ${r.Failure_Rate ? Math.round(r.Records * r.Failure_Rate) : 0} failures`).join(", ")}.`, concept: "External validation: comparing unsupervised clusters with a label they never used.", howToRead: "Bars above the grey bar are riskier-than-average modes.", why: "Shows how much failure risk differs between operating modes.", technical: "cluster_data.groupby('Cluster')['Machine failure'].agg(size, mean)." }}>
          <Bars data={[...sum.map((r) => ({ name: `Cluster ${r.Cluster}`, rate: r.Failure_Rate })), { name: "Overall", rate: overall }]} xKey="name" height={290} xLabel="Cluster" yLabel="Failure rate" tickFmt={(v) => pct(v, 0)} valueFmt={(v) => pct(v, 2)} series={[{ key: "rate", name: "Failure rate", color: C.bad }]} cellColor={(r) => (r.name === "Overall" ? C.slate : C.bad)} />
        </ChartCard>
        <ChartCard title="Cluster sizes: training vs test" kind="notebook" fileName="cluster_sizes" csv={ks.map((k) => ({ cluster: k, train: sum[k].Records, test: c.test_sizes[k] }))} subtitle="New (test) machines are assigned to the nearest trained centroid."
          explain={{ represents: "Number of records per cluster in the 80% training and 20% test splits.", axes: "X: cluster. Y: records.", patterns: `Test shares: ${ks.map((k) => `C${k} ${pct(c.test_sizes[k] / c.test_sizes.reduce((a: number, b: number) => a + b, 0), 0)}`).join(", ")}; training shares: ${ks.map((k) => `C${k} ${pct(sum[k].Records / total, 0)}`).join(", ")}.`, meaning: "Similar shares mean clusters generalise to unseen machines.", limits: "Test-split sizes are small.",
            insight: `Largest train–test share difference: ${(Math.max(...ks.map((k) => Math.abs(c.test_sizes[k] / c.test_sizes.reduce((a: number, b: number) => a + b, 0) - sum[k].Records / total))) * 100).toFixed(1)} percentage points.`, concept: "Out-of-sample assignment via kmeans.predict.", howToRead: "Compare the two bars per cluster.", why: "Checks stability of the grouping.", technical: "np.bincount(test_clusters)." }}>
          <Bars data={ks.map((k) => ({ name: `Cluster ${k}`, train: sum[k].Records, test: c.test_sizes[k] }))} xKey="name" height={290} xLabel="Cluster" yLabel="Records" series={[{ key: "train", name: "Training", color: C.brand }, { key: "test", name: "Test", color: C.cyan }]} valueFmt={(v) => v.toLocaleString()} />
        </ChartCard>
        <ChartCard title="Cluster feature profiles & centroids (standardised)" kind="notebook" fileName="cluster_profiles" csv={profRows} subtitle="Centroid position in standard deviations from the training average."
          explain={{ represents: "The centroid (centre) of every cluster in each input dimension.", axes: "X: feature. Y: centroid in SD units (0 = average).", patterns: `Biggest spread across clusters: ${profRows.map((r) => ({ f: r.feature, s: Math.max(...ks.map((k) => r[`Cluster ${k}`])) - Math.min(...ks.map((k) => r[`Cluster ${k}`])) })).sort((a, b) => b.s - a.s)[0].f}.`, meaning: "Each cluster is a distinct combination of operating values; the profile text above translates it into plain words.", limits: "Type_L / Type_M are 0/1 indicators standardised like the others.",
            insight: `Cluster ${sel} is characterised by ${traits[0] ? `${short(traits[0].f).toLowerCase()} (${traits[0].z.toFixed(2)} SD)` : "no strong deviation"}.`, concept: "A centroid is the mean position of all points in a cluster.", howToRead: "Bars above 0 = above average for that cluster.", why: "Turns abstract cluster ids into engineering descriptions.", technical: "kmeans_model.cluster_centers_ (scaled space)." }}>
          <Bars data={profRows} xKey="feature" height={320} angle={20} xLabel="Feature" yLabel="Centroid [SD]" domain={["auto", "auto"]} series={ks.map((k) => ({ key: `Cluster ${k}`, name: `Cluster ${k}`, color: CLUSTER_COLORS[k] }))} valueFmt={(v) => v.toFixed(2)} />
        </ChartCard>
        <ChartCard title="Centroids in original units" kind="derived" fileName="cluster_centroids_original" csv={origRows} subtitle="Centroids converted back with the notebook scaler."
          explain={{ represents: "Typical operating values for each cluster in real units.", axes: "Table: rows = clusters, columns = features in their own units.", patterns: `Torque centroids span ${fmt(Math.min(...ks.map((k) => orig[k]["Torque [Nm]"])), 1)}–${fmt(Math.max(...ks.map((k) => orig[k]["Torque [Nm]"])), 1)} Nm; speed ${fmt(Math.min(...ks.map((k) => orig[k]["Rotational speed [rpm]"])), 0)}–${fmt(Math.max(...ks.map((k) => orig[k]["Rotational speed [rpm]"])), 0)} rpm.`, meaning: "Use these as reference operating points per regime.", limits: "Centroids are averages; individual machines vary widely.",
            insight: "Centroid values give engineers concrete numbers to compare live machine readings against.", concept: "Inverse-transforming the centroid reverses standardisation.", howToRead: "Read across a row to see one regime.", why: "Makes clusters communicable to non-ML staff.", technical: "scaler.inverse_transform(kmeans_model.cluster_centers_)." }}>
          <div className="overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full divide-y divide-slate-200 text-sm"><thead><tr><th className="th">Cluster</th>{Object.keys(origRows[0]).slice(1).map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{origRows.map((r) => <tr key={r.cluster}>{Object.values(r).map((v, i) => <td key={i} className="td">{String(v)}</td>)}</tr>)}</tbody></table></div>
        </ChartCard>
        <ChartCard title="PCA view of clusters with centroids" kind="derived" fileName="cluster_pca" csv={c.centroids_pca.map((p: number[], k: number) => ({ cluster: k, pc1: p[0], pc2: p[1] }))} subtitle="Clusters projected to the two PCA components; large markers are centroids."
          explain={{ represents: "The clusters as seen in the notebook’s 2-component PCA space.", axes: "X: PC1. Y: PC2. Big dots: centroids.", patterns: `Silhouette score (training, 2,000-point sample) = ${fmt(c.silhouette_train, 2)} (0 = overlapping, 1 = well separated).`, meaning: c.silhouette_train < 0.5 ? "Below 0.5 suggests clusters overlap rather than forming sharply separated groups." : "A high score indicates well-separated clusters.", limits: "PCA keeps only part of the variance, so overlap in 2-D may overstate or understate overlap in 7-D.",
            insight: `Distance between centroids: C0–C1 ${Math.hypot(c.centroids_pca[0][0] - c.centroids_pca[1][0], c.centroids_pca[0][1] - c.centroids_pca[1][1]).toFixed(2)}, C0–C2 ${Math.hypot(c.centroids_pca[0][0] - c.centroids_pca[2][0], c.centroids_pca[0][1] - c.centroids_pca[2][1]).toFixed(2)} PCA units.`, concept: "Visualising clusters in a reduced space.", howToRead: "Large dots mark each cluster centre.", why: "Quick visual check of cluster separation.", technical: "pca.transform(kmeans_model.cluster_centers_)." }}>
          <ZoomScatter height={380} xLabel="Principal component 1" yLabel="Principal component 2" series={[...ks.map((k) => ({ name: `Cluster ${k}`, color: CLUSTER_COLORS[k], size: 14, data: pts.filter((p) => p.cluster === k).map((p) => ({ x: p.pc1, y: p.pc2 })) })), { name: "Centroids", color: C.navy, size: 260, data: c.centroids_pca.map((p: number[]) => ({ x: p[0], y: p[1] })) }]} />
        </ChartCard>
        <ChartCard title="Elbow method" kind="notebook" fileName="elbow" csv={el.k.map((k: number, i: number) => ({ k, inertia: el.inertia[i] }))} subtitle="K-Means inertia for k = 1 … 8 on scaled training data."
          explain={{ represents: "How tightly points hug their centroid as the number of clusters grows.", axes: "X: number of clusters k. Y: inertia (sum of squared distances to centroid; lower = tighter).", patterns: `Inertia falls from ${Math.round(el.inertia[0]).toLocaleString()} (k=1) to ${Math.round(el.inertia[el.inertia.length - 1]).toLocaleString()} (k=${el.k[el.k.length - 1]}); the decline is smooth, with the first clear slowdown near k = ${slow}.`, meaning: "There is no sharp elbow, so the choice of k = 3 is a pragmatic, not a data-proven, number.", limits: "Inertia always falls with larger k; the notebook states k = 3 is an initial choice.",
            insight: `Going from k=1 to k=3 removes ${pct(1 - el.inertia[2] / el.inertia[0], 0)} of inertia; k=3→8 removes a further ${pct((el.inertia[2] - el.inertia[7]) / el.inertia[0], 0)}.`, concept: "The elbow heuristic looks for where extra clusters stop paying off.", howToRead: "Look for the bend in the line.", why: "Supports choosing a reasonable cluster count.", technical: "KMeans(k, random_state=42, n_init=10).inertia_ for k in 1..8." }}>
          <ZoomScatter height={340} xLabel="Number of clusters (k)" yLabel="Inertia" series={[{ name: "Inertia", color: C.brand, line: true, size: 70, data: el.k.map((k: number, i: number) => ({ x: k, y: el.inertia[i] })) }]} xFmt={(v) => String(Math.round(v))} />
        </ChartCard>
      </div>
    </div>
  );
}
