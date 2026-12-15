import { ReactNode, useRef } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Badge } from "./ui";
import { Explain, ExplainProps } from "./Explain";
import type { Any } from "../services/api";

function toCsv(rows: Any[]): string {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v: Any) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
}
function save(blob: Blob, name: string) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function savePng(root: HTMLElement, name: string) {
  const svgs = Array.from(root.querySelectorAll("svg")) as SVGSVGElement[];
  const svg = svgs.sort((a, b) => { const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(); return rb.width * rb.height - ra.width * ra.height; })[0];
  if (!svg) return;
  const r = svg.getBoundingClientRect();
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(r.width)); clone.setAttribute("height", String(r.height));
  clone.removeAttribute("style"); clone.setAttribute("font-family", "Arial, Helvetica, sans-serif");
  const bg = document.createElementNS("http://www.w3.org/2000/svg", "rect");
  bg.setAttribute("width", "100%"); bg.setAttribute("height", "100%"); bg.setAttribute("fill", "#fff");
  clone.insertBefore(bg, clone.firstChild);
  const img = new Image();
  img.onload = () => {
    const c = document.createElement("canvas"); c.width = r.width * 2; c.height = r.height * 2;
    const ctx = c.getContext("2d")!; ctx.scale(2, 2); ctx.drawImage(img, 0, 0, r.width, r.height);
    c.toBlob((b) => b && save(b, name));
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(clone));
}

interface Props {
  title: string; subtitle?: string; kind: Parameters<typeof Badge>[0]["kind"]; csv?: Any[]; fileName: string; children: ReactNode;
  controls?: ReactNode; explain: ExplainProps; className?: string;
}
export function ChartCard({ title, subtitle, kind, csv, fileName, children, controls, explain, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const btn = "inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-slate-50";
  return (
    <section className={`card p-4 sm:p-5 ${className}`} aria-label={title}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-navy-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-muted">{subtitle}</p>}
          <div className="mt-1.5"><Badge kind={kind} /></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} onClick={() => ref.current && savePng(ref.current, `${fileName}.png`)} title="Download this chart as a PNG image"><Download size={13} /> PNG</button>
          {csv && csv.length > 0 && <button className={btn} onClick={() => save(new Blob([toCsv(csv)], { type: "text/csv" }), `${fileName}.csv`)} title="Download the data behind this chart"><FileSpreadsheet size={13} /> CSV</button>}
        </div>
      </header>
      {controls && <div className="mb-3 flex flex-wrap items-end gap-3">{controls}</div>}
      <div ref={ref}>{children}</div>
      <Explain {...explain} />
    </section>
  );
}
