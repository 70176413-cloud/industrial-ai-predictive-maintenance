import { ReactNode, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, BarChart3, Boxes, Cpu, Database, FlaskConical, Gauge, LayoutDashboard, LineChart, Menu, Network, ScatterChart, ShieldAlert, X, CheckCircle2, AlertTriangle } from "lucide-react";
import { useApi } from "../hooks/useApi";
import { api } from "../services/api";

export const NAV = [
  { group: "Dashboard", items: [{ id: "overview", label: "Executive Overview", icon: LayoutDashboard }] },
  { group: "Predict", items: [
    { id: "predict", label: "Failure Prediction", icon: Activity },
    { id: "failure-type", label: "Failure Type", icon: ShieldAlert },
    { id: "torque", label: "Torque Estimation", icon: Gauge }] },
  { group: "Analytics", items: [
    { id: "model-lab", label: "Model Lab", icon: FlaskConical },
    { id: "classification", label: "Classification", icon: BarChart3 },
    { id: "regression", label: "Regression", icon: LineChart },
    { id: "pca", label: "PCA", icon: Boxes },
    { id: "clusters", label: "K-Means Clusters", icon: Network },
    { id: "features", label: "Feature Explorer", icon: ScatterChart }] },
  { group: "Data", items: [{ id: "dataset", label: "Dataset Explorer", icon: Database }] },
];

function Status() {
  const { data, error } = useApi(() => api.health(), []);
  if (error) return <div className="flex items-start gap-2 text-xs text-red-200"><AlertTriangle size={14} className="mt-0.5 shrink-0" /> Backend unreachable</div>;
  if (!data) return <div className="text-xs text-slate-400">Connecting…</div>;
  const ok = data.artifacts_ready && data.all_verified;
  return (
    <div className={`flex items-start gap-2 text-xs ${ok ? "text-emerald-300" : "text-amber-300"}`}>
      {ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0" /> : <AlertTriangle size={14} className="mt-0.5 shrink-0" />}
      <span>{ok ? `${data.n_models_loaded} notebook models loaded & verified` : data.artifacts_ready ? "Some models failed verification" : "Notebook artifacts missing"}</span>
    </div>
  );
}

export function Layout({ route, go, children }: { route: string; go: (r: string) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const sidebar = (
    <nav className="flex h-full flex-col bg-gradient-to-b from-navy-900 to-navy-700 p-4 text-white" aria-label="Main navigation">
      <button onClick={() => go("intro")} className="mb-6 flex items-center gap-3 px-2 text-left">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand to-cyan"><Cpu size={19} /></div>
        <div><div className="text-sm font-extrabold tracking-wide">INDUSTRIAL AI</div><div className="text-[11px] text-slate-300">Predictive Maintenance</div></div>
      </button>
      <div className="flex-1 space-y-5 overflow-y-auto pr-1">
        {NAV.map((g) => (
          <div key={g.group}>
            <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-widest text-slate-400">{g.group}</div>
            {g.items.map((it) => (
              <button key={it.id} onClick={() => { go(it.id); setOpen(false); }} aria-current={route === it.id ? "page" : undefined}
                className={`mb-0.5 flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition ${route === it.id ? "bg-white/15 text-white shadow-inner" : "text-slate-200 hover:bg-white/10"}`}>
                <it.icon size={17} className={route === it.id ? "text-cyan" : "text-slate-300"} />{it.label}
              </button>))}
          </div>))}
      </div>
      <div className="mt-4 rounded-xl bg-white/10 p-3"><Status /></div>
    </nav>
  );
  return (
    <div className="min-h-screen lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      <div className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2 font-extrabold text-navy-900"><Cpu size={18} className="text-brand" /> INDUSTRIAL AI</div>
        <button onClick={() => setOpen(true)} aria-label="Open navigation" className="rounded-lg border border-slate-300 p-2"><Menu size={18} /></button>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72"><button className="absolute right-3 top-3 z-10 text-white" onClick={() => setOpen(false)} aria-label="Close navigation"><X /></button>{sidebar}</div>
        </div>)}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          <motion.div key={route} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>{children}</motion.div>
        </AnimatePresence>
      </main>
    </div>
  );
}
