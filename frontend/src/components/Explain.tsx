import { ChevronDown, Lightbulb } from "lucide-react";
import type { ReactNode } from "react";

export interface ExplainProps {
  represents: ReactNode; axes: ReactNode; patterns: ReactNode; meaning: ReactNode; limits: ReactNode;
  insight: ReactNode;               // must be computed from real data by the caller
  concept: ReactNode; howToRead: ReactNode; why: ReactNode; technical: ReactNode;
}

function Acc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group rounded-xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-navy-900">
        {title}<ChevronDown size={16} className="text-muted transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-slate-100 px-3.5 py-3 text-sm leading-relaxed text-ink">{children}</div>
    </details>
  );
}

export function Explain(p: ExplainProps) {
  const rows: [string, ReactNode][] = [
    ["What it shows", p.represents], ["Axes / encoding", p.axes], ["Patterns visible", p.patterns],
    ["Meaning for maintenance", p.meaning], ["Limitations", p.limits],
  ];
  return (
    <div className="mt-5 border-t border-slate-200 pt-4">
      <h4 className="text-sm font-bold text-navy-900">What does this graph tell us?</h4>
      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm leading-relaxed sm:grid-cols-[170px_1fr]">
        {rows.map(([k, v]) => (<div key={k} className="contents"><dt className="font-semibold text-muted">{k}</dt><dd className="text-ink">{v}</dd></div>))}
      </dl>
      <div className="mt-3 flex gap-3 rounded-xl border border-blue-200 bg-gradient-to-r from-blue-50 to-cyan-50 p-3.5">
        <Lightbulb size={18} className="mt-0.5 shrink-0 text-brand" />
        <div className="text-sm text-navy-900"><div className="text-xs font-bold uppercase tracking-wide text-brand">Key Insight</div><div className="mt-0.5 leading-relaxed">{p.insight}</div></div>
      </div>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <Acc title="Learn the ML concept">{p.concept}</Acc>
        <Acc title="How to read this chart">{p.howToRead}</Acc>
        <Acc title="Why this result matters">{p.why}</Acc>
        <Acc title="Technical details">{p.technical}</Acc>
      </div>
    </div>
  );
}
