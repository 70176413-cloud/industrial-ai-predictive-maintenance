import { useState } from "react";
import { Database, Loader2, Play } from "lucide-react";
import { api } from "../services/api";
import type { Any } from "../services/api";
import { NumberField, SelectField } from "./ui";

export interface FormValues { type: string; air: string; process: string; rpm: string; torque: string; wear: string }
export const DEFAULTS: FormValues = { type: "L", air: "298.1", process: "308.6", rpm: "1551", torque: "42.8", wear: "0" };

const LIMITS: Record<string, [number, number, string]> = {
  air: [250, 400, "Air temperature"], process: [250, 420, "Process temperature"], rpm: [1, 10000, "Rotational speed"], torque: [0, 300, "Torque"], wear: [0, 1000, "Tool wear"],
};

export function parseForm(v: FormValues, fields: string[]) {
  const errors: Record<string, string> = {}; const num: Record<string, number> = {};
  for (const k of fields.filter((f) => f !== "type")) {
    const raw = (v as Any)[k] as string;
    if (raw.trim() === "") { errors[k] = "Required"; continue; }
    const n = Number(raw);
    if (!isFinite(n)) { errors[k] = "Enter a valid number"; continue; }
    const [lo, hi, nm] = LIMITS[k];
    if (n < lo || n > hi) errors[k] = `${nm} must be between ${lo} and ${hi}`;
    num[k] = n;
  }
  return { errors, num, ok: Object.keys(errors).length === 0 };
}

export function MachineForm({ values, setValues, fields, errors, onSubmit, busy, submitLabel, children }: {
  values: FormValues; setValues: (v: FormValues) => void; fields: string[]; errors: Record<string, string>; onSubmit: () => void; busy: boolean; submitLabel: string; children?: React.ReactNode;
}) {
  const [loading, setLoading] = useState("");
  const [loadErr, setLoadErr] = useState("");
  const set = (k: keyof FormValues) => (val: string) => setValues({ ...values, [k]: val });
  const loadReal = async (failure: "0" | "1") => {
    setLoading(failure); setLoadErr("");
    try {
      const first = await api.dataset(`failure=${failure}&page=1&page_size=1`);
      const page = 1 + Math.floor(Math.random() * first.total);
      const r = (await api.dataset(`failure=${failure}&page=${page}&page_size=1`)).rows[0];
      setValues({ type: r.Type, air: String(r["Air temperature [K]"]), process: String(r["Process temperature [K]"]), rpm: String(r["Rotational speed [rpm]"]), torque: String(r["Torque [Nm]"]), wear: String(r["Tool wear [min]"]) });
    } catch (e) { setLoadErr((e as Error).message); } finally { setLoading(""); }
  };
  const F = (k: keyof FormValues, label: string, unit: string, step: string, hint: string) => fields.includes(k) && (
    <div key={k}><NumberField label={label} unit={unit} step={step} value={values[k]} onChange={set(k)} hint={hint} />{errors[k] && <p className="mt-1 text-xs font-medium text-bad" role="alert">{errors[k]}</p>}</div>);
  return (
    <form className="card self-start p-5 xl:sticky xl:top-6" onSubmit={(e) => { e.preventDefault(); onSubmit(); }} noValidate>
      <h3 className="mb-4 text-base font-bold text-navy-900">Machine operating conditions</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.includes("type") && <SelectField label="Machine type" value={values.type} onChange={set("type")} hint="Product quality variant: L (low), M (medium) or H (high)." options={[{ value: "L", label: "L — Low quality" }, { value: "M", label: "M — Medium quality" }, { value: "H", label: "H — High quality" }]} />}
        {F("air", "Air temperature", "K", "0.1", "Ambient air temperature in Kelvin (dataset range about 295–305 K).")}
        {F("process", "Process temperature", "K", "0.1", "Machining process temperature in Kelvin (dataset range about 305–313 K).")}
        {F("rpm", "Rotational speed", "rpm", "1", "Spindle speed (dataset range about 1,168–2,886 rpm).")}
        {F("torque", "Torque", "Nm", "0.1", "Torque applied (dataset range about 3.8–76.6 Nm).")}
        {F("wear", "Tool wear", "min", "1", "Minutes the tool has been in use (dataset range 0–253 min).")}
      </div>
      {children}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} {submitLabel}</button>
        <button type="button" className="btn-ghost" onClick={() => loadReal("0")} disabled={!!loading}>{loading === "0" ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />} Load a real normal record</button>
        <button type="button" className="btn-ghost" onClick={() => loadReal("1")} disabled={!!loading}>{loading === "1" ? <Loader2 size={14} className="animate-spin" /> : <Database size={14} />} Load a real failure record</button>
      </div>
      {loadErr && <p className="mt-2 text-xs text-bad" role="alert">{loadErr}</p>}
      <p className="mt-3 text-xs text-muted">Real records come from the dataset (they may belong to the model’s training split).</p>
    </form>
  );
}
