import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Cpu } from "lucide-react";

function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!, ctx = cv.getContext("2d")!;
    let w = 0, h = 0, raf = 0;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pts: { x: number; y: number; vx: number; vy: number }[] = [];
    const resize = () => {
      const dpr = window.devicePixelRatio || 1; w = cv.clientWidth; h = cv.clientHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.min(90, Math.floor((w * h) / 14000)); pts.length = 0;
      for (let i = 0; i < n; i++) pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35 });
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        if (!reduce) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > w) p.vx *= -1; if (p.y < 0 || p.y > h) p.vy *= -1; }
        ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, 6.283); ctx.fillStyle = "rgba(50,197,233,.85)"; ctx.fill();
      }
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
        if (d < 130) { ctx.strokeStyle = `rgba(54,120,246,${0.45 * (1 - d / 130)})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(pts[i].x, pts[i].y); ctx.lineTo(pts[j].x, pts[j].y); ctx.stroke(); }
      }
      raf = requestAnimationFrame(draw);
    };
    resize(); draw(); window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}

function Gear({ cx, cy, r, teeth, dur, rev }: { cx: number; cy: number; r: number; teeth: number; dur: number; rev?: boolean }) {
  const t = Array.from({ length: teeth }, (_, i) => i * (360 / teeth));
  return (
    <g style={{ transformOrigin: `${cx}px ${cy}px`, animation: `spin ${dur}s linear infinite ${rev ? "reverse" : ""}` }}>
      {t.map((a) => <rect key={a} x={cx - r * 0.1} y={cy - r * 1.18} width={r * 0.2} height={r * 0.28} rx={2} fill="#3678F6" transform={`rotate(${a} ${cx} ${cy})`} />)}
      <circle cx={cx} cy={cy} r={r} fill="#172B4D" stroke="#3678F6" strokeWidth={3} />
      <circle cx={cx} cy={cy} r={r * 0.42} fill="#101B35" stroke="#32C5E9" strokeWidth={2.5} />
    </g>
  );
}

function Illustration() {
  const nodes = [[60, 60], [60, 150], [60, 240], [250, 100], [250, 200], [400, 150]];
  return (
    <svg viewBox="0 0 460 320" className="w-full max-w-md" role="img" aria-label="Industrial machine connected to a neural network">
      <style>{`@keyframes spin{to{transform:rotate(360deg)}} @keyframes pulse{0%,100%{opacity:.35}50%{opacity:1}}`}</style>
      <rect x="10" y="10" width="440" height="300" rx="28" fill="rgba(255,255,255,.04)" stroke="rgba(255,255,255,.15)" />
      {[[60, 60, 250, 100], [60, 60, 250, 200], [60, 150, 250, 100], [60, 150, 250, 200], [60, 240, 250, 100], [60, 240, 250, 200], [250, 100, 400, 150], [250, 200, 400, 150]].map(([a, b, c, d], i) => (
        <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="#32C5E9" strokeOpacity=".55" strokeWidth="1.5" strokeDasharray="4 4" style={{ animation: `pulse 2.8s ${i * 0.25}s infinite` }} />))}
      {nodes.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 5 ? 15 : 11} fill={i === 5 ? "#16A36A" : "#101B35"} stroke={i === 5 ? "#7CF0BA" : "#32C5E9"} strokeWidth="2.5" />)}
      <Gear cx={330} cy={262} r={26} teeth={10} dur={14} /><Gear cx={382} cy={240} r={17} teeth={8} dur={9} rev />
      <text x="60" y="30" fontSize="11" fill="#9FB4D6" textAnchor="middle">sensors</text>
      <text x="250" y="30" fontSize="11" fill="#9FB4D6" textAnchor="middle">models</text>
      <text x="400" y="30" fontSize="11" fill="#9FB4D6" textAnchor="middle">alert</text>
    </svg>
  );
}

export default function Landing({ enter }: { enter: () => void }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-navy-900 via-navy-700 to-[#0b1328] text-white">
      <Particles />
      <div className="relative mx-auto flex min-h-screen max-w-6xl flex-col justify-center gap-10 px-6 py-12 lg:flex-row lg:items-center">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7 }} className="max-w-xl">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-cyan"><Cpu size={14} /> Machine-learning project</div>
          <h1 className="bg-gradient-to-r from-white to-cyan bg-clip-text text-5xl font-black tracking-tight text-transparent sm:text-6xl">INDUSTRIAL AI</h1>
          <h2 className="mt-3 text-xl font-semibold text-blue-100 sm:text-2xl">Machine Failure Prediction &amp; Predictive Maintenance</h2>
          <p className="mt-5 text-base leading-relaxed text-slate-200">
            An interactive analytics platform built on a real scikit-learn notebook. Explore the AI4I 2020 machine dataset, compare the trained models, and run live
            predictions for machine failure, failure type and torque — all using the notebook’s own fitted models.
          </p>
          <p className="mt-6 text-sm text-slate-300">Built by</p>
          <p className="text-base font-semibold text-white">Faizan ul Rasool &nbsp;·&nbsp; Rabiya Kashif &nbsp;·&nbsp; Azka Asif</p>
          <button onClick={enter} className="btn-primary mt-8 px-6 py-3 text-base shadow-lg shadow-brand/30">Enter Dashboard <ArrowRight size={18} /></button>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8, delay: 0.15 }} className="flex flex-1 justify-center"><Illustration /></motion.div>
      </div>
    </div>
  );
}
