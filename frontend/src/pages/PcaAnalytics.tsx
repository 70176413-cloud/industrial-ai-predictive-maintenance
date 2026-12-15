import { useState } from "react";
import { Boxes } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import { ChartCard } from "../components/ChartCard";
import { ErrorBox, Loading, MetricCard, Note, PageHeader, Segmented } from "../components/ui";
import { Bars } from "../charts/Bars";
import { ZoomScatter } from "../charts/ZoomScatter";
import { C, CLUSTER_COLORS, TooltipBox, axisLabel, axisTick, fmt, pct } from "../charts/theme";

export default function PcaAnalytics() {
  const pc = useApi(() => api.pca(), []);
  const cls = useApi(() => api.classification(), []);
  const [color, setColor] = useState<"failure" | "cluster">("failure");
  if (pc.error || cls.error) return <ErrorBox error={(pc.error || cls.error)!} onRetry={() => { pc.reload(); cls.reload(); }} />;
  if (!pc.data || !cls.data) return <Loading />;
  const p = pc.data, full: number[] = p.full_explained_variance_ratio_DERIVED, cum: number[] = p.full_cumulative_DERIVED, nb: number[] = p.explained_variance_ratio_notebook;
  const rows = full.map((v, i) => ({ pc: `PC${i + 1}`, variance: v, cumulative: cum[i], kept: i < p.n_components_notebook }));
  const need90 = cum.findIndex((c) => c >= 0.9) + 1, need95 = cum.findIndex((c) => c >= 0.95) + 1;
  const ev = cls.data.evaluation, lr = ev.find((r: any) => r.model === "Logistic Regression"), pl = ev.find((r: any) => r.model === "PCA + Logistic Regression");
  const feats: string[] = p.feature_names, L = p.loadings_notebook;
  const loadRows = feats.map((f) => ({ feature: f, PC1: L.PC1[f], PC2: L.PC2[f] }));
  const topPC1 = [...loadRows].sort((a, b) => Math.abs(b.PC1) - Math.abs(a.PC1))[0], topPC2 = [...loadRows].sort((a, b) => Math.abs(b.PC2) - Math.abs(a.PC2))[0];
  const pts = p.points_sample as any[];
  const series = color === "failure"
    ? [{ name: "No failure", color: C.slate, size: 14, data: pts.filter((r) => !r.failure).map((r) => ({ x: r.pc1, y: r.pc2, cluster: r.cluster })) }, { name: "Failure", color: C.bad, size: 30, data: pts.filter((r) => r.failure).map((r) => ({ x: r.pc1, y: r.pc2, cluster: r.cluster })) }]
    : [0, 1, 2].map((k) => ({ name: `Cluster ${k}`, color: CLUSTER_COLORS[k], size: 16, data: pts.filter((r) => r.cluster === k).map((r) => ({ x: r.pc1, y: r.pc2, cluster: k })) }));
  const perf = [{ metric: "Precision", orig: lr.precision, pca: pl.precision }, { metric: "Recall", orig: lr.recall, pca: pl.recall }, { metric: "F1", orig: lr.f1, pca: pl.f1 }, { metric: "Balanced acc.", orig: lr.balanced_accuracy, pca: pl.balanced_accuracy }, { metric: "Accuracy", orig: lr.accuracy, pca: pl.accuracy }];
  const lost = 1 - p.variance_retained_notebook;
  const q = (a: number[], f: number) => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(f * (b.length - 1))]; };
  const nrm = pts.filter((r) => !r.failure), flr = pts.filter((r) => r.failure);
  const box = { x: [q(nrm.map((r) => r.pc1), 0.05), q(nrm.map((r) => r.pc1), 0.95)], y: [q(nrm.map((r) => r.pc2), 0.05), q(nrm.map((r) => r.pc2), 0.95)] };
  const inside = flr.filter((r) => r.pc1 >= box.x[0] && r.pc1 <= box.x[1] && r.pc2 >= box.y[0] && r.pc2 <= box.y[1]).length / Math.max(1, flr.length);
  return (
    <div className="space-y-6">
      <PageHeader icon={<Boxes size={22} />} title="PCA Analytics" subtitle="Principal Component Analysis compresses the 7 model inputs into 2 components. See how much information survives and what that does to Logistic Regression." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Original features" value="7" sub="5 numeric + Type_L + Type_M" /><MetricCard label="Reduced features" value={String(p.n_components_notebook)} sub="Notebook uses 2 components" tone="cyan" />
        <MetricCard label="Information retained" value={pct(p.variance_retained_notebook, 2)} sub={`PC1 ${pct(nb[0], 1)} + PC2 ${pct(nb[1], 1)}`} tone="ok" /><MetricCard label="Information discarded" value={pct(lost, 2)} sub={`${need90} comps reach 90%, ${need95} reach 95%`} tone="warn" />
      </div>
      <div className="card p-5"><h2 className="text-base font-bold text-navy-900">Original feature space vs reduced feature space</h2>
        <p className="mt-1 text-sm leading-relaxed text-ink">The original space has <b>7 dimensions</b> (air temperature, process temperature, speed, torque, tool wear, Type_L, Type_M). PCA rotates the standardised data onto new axes (components) ordered by how much variation they capture, and keeps the first {p.n_components_notebook}. They retain <b>{pct(p.variance_retained_notebook, 1)}</b> of the variance but discard {pct(lost, 1)}. Variance is not the same as usefulness: a rare failure may depend on a small-variance direction that PCA throws away.</p></div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Explained variance per component" kind="derived" fileName="pca_explained_variance" csv={rows} subtitle="Full 7-component PCA fitted on the same scaled training data (the notebook fits only the first two)."
          explain={{ represents: "How much of the data’s total variation each principal component holds, and the running total.", axes: "X: component. Left Y: variance share (bars). Cumulative share (line, 0–1). Blue bars: components kept in the notebook.", patterns: `PC1 ${pct(full[0], 1)}, PC2 ${pct(full[1], 1)}; ${need90} components are needed for 90%.`, meaning: full[0] < 0.4 ? "No single component dominates, so two components cannot summarise everything." : "The first component dominates, so a few components summarise most of the data.", limits: "Components 3–7 come from a derived full PCA; the notebook only computes two. Variance explained ≠ predictive value.",
            insight: `Two components keep ${pct(cum[1], 1)} of variance; keeping ${need95} would keep at least 95%.`, concept: "Explained variance ratio = eigenvalue / sum of eigenvalues.", howToRead: "Look for an ‘elbow’ in the bars where extra components add little.", why: "Choosing the number of components trades compression against information loss.", technical: "sklearn PCA(n_components=7).fit(X_train_scaled); the notebook’s pca uses n_components=2." }}>
          <div className="h-[340px]"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={rows} margin={{ top: 8, right: 16, bottom: 24, left: 8 }}>
            <CartesianGrid stroke={C.grid} strokeDasharray="3 3" /><XAxis dataKey="pc" tick={axisTick} label={axisLabel("Principal component", { position: "insideBottom", offset: -14 })} />
            <YAxis tick={axisTick} domain={[0, 1]} width={56} tickFormatter={(v) => `${Math.round(v * 100)}%`} label={axisLabel("Variance explained", { angle: -90, position: "insideLeft", offset: 4, style: { textAnchor: "middle" } })} />
            <Tooltip content={<TooltipBox valueFmt={(v) => pct(v, 2)} />} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <ReferenceLine y={0.9} stroke={C.warn} strokeDasharray="4 4" label={{ value: "90%", fill: "#18243A", fontSize: 11, position: "right" }} />
            <Bar dataKey="variance" name="Variance explained" isAnimationActive={false} radius={[6, 6, 0, 0]} fill={C.brand} />
            <Line dataKey="cumulative" name="Cumulative" stroke={C.navy} strokeWidth={2.5} dot={{ r: 4 }} isAnimationActive={false} /></ComposedChart></ResponsiveContainer></div>
        </ChartCard>
        <ChartCard title="Two-dimensional PCA scatter" kind="derived" fileName="pca_scatter" csv={pts} subtitle={`Training records projected onto PC1 and PC2. ${pc.data && "Display sample: all failures + 1,500 random normals."}`}
          controls={<Segmented value={color} onChange={setColor} label="Colour by" options={[{ value: "failure", label: "Failure label" }, { value: "cluster", label: "K-Means cluster" }]} />}
          explain={{ represents: "Each dot is a machine record compressed to two numbers.", axes: `X: PC1 (${pct(nb[0], 1)} of variance, mostly ${topPC1.feature.replace(/ \[.*/, "")}). Y: PC2 (${pct(nb[1], 1)}, mostly ${topPC2.feature.replace(/ \[.*/, "")}).`, patterns: `${pct(inside, 0)} of failure points fall inside the central 90% range (both axes) of normal points.`, meaning: inside > 0.5 ? "Most failures overlap with normal records in this 2-D view, so two components do not isolate failures." : "Many failures lie toward the edge of the normal cloud, so these two components carry some failure signal.", limits: "Sample for readability; failures are over-represented in the sample compared with the real 3.4% rate.",
            insight: `PC1 is dominated by ${topPC1.feature} (loading ${fmt(topPC1.PC1, 2)}); PC2 by ${topPC2.feature} (${fmt(topPC2.PC2, 2)}).`, concept: "PCA projects data onto orthogonal directions of maximum variance.", howToRead: "Toggle colours; zoom in on the centre where most points overlap.", why: "Visual sanity check on whether a 2-D summary can separate failures.", technical: "X_train_pca = pca.fit_transform(X_train_scaled) from the notebook." }}>
          <ZoomScatter height={380} xLabel="Principal component 1" yLabel="Principal component 2" series={series} extra={(pt) => [`Cluster ${pt.cluster}`]} />
        </ChartCard>
        <ChartCard title="Component loadings (what PC1 and PC2 are made of)" kind="notebook" fileName="pca_loadings" csv={loadRows} subtitle="Weights of each original feature in the two kept components."
          explain={{ represents: "How the original features combine to form each component.", axes: "Y: feature. X: loading (−1 to 1).", patterns: `PC1 is led by ${topPC1.feature}; PC2 by ${topPC2.feature}.`, meaning: "Components mix several physical signals, which makes them harder to interpret than raw measurements.", limits: "Signs are arbitrary (flipping all signs of one component is equivalent).",
            insight: `Largest absolute loadings: ${topPC1.feature} on PC1 (${fmt(topPC1.PC1, 2)}) and ${topPC2.feature} on PC2 (${fmt(topPC2.PC2, 2)}).`, concept: "Loadings = pca.components_ rows.", howToRead: "Long bars = strong influence on that component.", why: "Explains the new axes in engineering terms.", technical: "pca.components_ on standardised features." }}>
          <Bars horizontal data={loadRows} xKey="feature" height={320} yWidth={170} xLabel="Loading" domain={[-1, 1]} series={[{ key: "PC1", name: "PC1", color: C.brand }, { key: "PC2", name: "PC2", color: C.cyan }]} valueFmt={(v) => v.toFixed(3)} />
        </ChartCard>
        <ChartCard title="PCA performance comparison (Logistic Regression)" kind="test" fileName="pca_performance" csv={perf} subtitle="Same classifier on 7 original features vs 2 principal components (test set)."
          explain={{ represents: "What compressing the inputs to 2 components does to failure detection.", axes: "X: metric. Y: score (0–1). Two bars per metric.", patterns: `F1 falls from ${fmt(lr.f1, 3)} to ${fmt(pl.f1, 3)}; recall ${fmt(lr.recall, 2)} → ${fmt(pl.recall, 2)}, precision ${fmt(lr.precision, 2)} → ${fmt(pl.precision, 2)}.`, meaning: `Keeping ${pct(p.variance_retained_notebook, 0)} of variance still costs ${pct((lr.f1 - pl.f1) / lr.f1, 0)} of the F1 score.`, limits: "Illustrative: 2 components are a notebook choice, not a tuned optimum.",
            insight: `Dimensionality reduction removed ${pct(lost, 1)} of variance and reduced test F1 by ${fmt(lr.f1 - pl.f1, 3)}.`, concept: "PCA is unsupervised: it ignores the failure label, so it can discard exactly the directions that separate failures.", howToRead: "Compare each orange/blue pair; lower orange = a loss from PCA.", why: "A warning against compressing features blindly.", technical: "pca_model = LogisticRegression(class_weight='balanced') fitted on X_train_pca; compared with classification_model." }}>
          <Bars data={perf} xKey="metric" height={320} xLabel="Metric" yLabel="Score" domain={[0, 1]} series={[{ key: "orig", name: "Original 7 features", color: C.brand }, { key: "pca", name: "PCA 2 components", color: C.warn }]} />
        </ChartCard>
      </div>
      <Note tone="info">Why can PCA reduce performance? PCA keeps directions with the <b>most variance</b>, not the most <b>failure-related</b> information. If failures depend on subtle combinations (e.g. torque × speed = power), the discarded components may matter most.</Note>
    </div>
  );
}
