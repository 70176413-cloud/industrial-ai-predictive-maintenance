// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  notebookError?: Any;
  constructor(message: string, status = 0, notebookError?: Any) {
    super(message);
    this.status = status;
    this.notebookError = notebookError;
  }
}

function detailToText(detail: Any): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail))
    return detail.map((d: Any) => `${(d.loc ?? []).slice(1).join(".") || "input"}: ${d.msg}`).join("; ");
  return "Request failed.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api${path}`, init);
  } catch {
    throw new ApiError("Cannot reach the backend API. Make sure the backend is running (start.bat starts it for you).");
  }
  if (!res.ok) {
    let body: Any = {};
    try { body = await res.json(); } catch { /* ignore */ }
    throw new ApiError(detailToText(body.detail), res.status, body.notebook_error);
  }
  return res.json() as Promise<T>;
}

export interface Filters {
  types: string[];
  failure: "" | "0" | "1";
  ranges: Partial<Record<"air" | "process" | "rpm" | "torque" | "wear", [number, number]>>;
}
export const emptyFilters: Filters = { types: [], failure: "", ranges: {} };

export function filterQuery(f: Filters, ranges?: Record<string, [number, number]>): string {
  const p = new URLSearchParams();
  if (f.types.length && f.types.length < 3) p.set("types", f.types.join(","));
  if (f.failure) p.set("failure", f.failure);
  for (const [k, v] of Object.entries(f.ranges)) {
    if (!v) continue;
    const full = ranges?.[k];
    if (full && v[0] <= full[0] && v[1] >= full[1]) continue; // untouched slider
    p.set(`${k}_min`, String(v[0]));
    p.set(`${k}_max`, String(v[1]));
  }
  return p.toString();
}

const cache = new Map<string, Promise<Any>>();
function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { cache.delete(key); throw e; }));
  return cache.get(key) as Promise<T>;
}
const post = (path: string, body: unknown) =>
  request<Any>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  health: () => request<Any>("/health"),
  overview: (q: string) => request<Any>(`/overview?${q}`),
  modelMetrics: () => cached("mm", () => request<Any>("/model-metrics")),
  classification: () => cached("cls", () => request<Any>("/classification-results")),
  regression: () => cached("reg", () => request<Any>("/regression-results")),
  clusters: () => cached("clu", () => request<Any>("/clusters")),
  pca: () => cached("pca", () => request<Any>("/pca")),
  datasetSummary: () => cached("dss", () => request<Any>("/dataset/summary")),
  dataset: (q: string) => request<Any>(`/dataset?${q}`),
  datasetDownloadUrl: (q: string) => `${API_BASE_URL}/api/dataset/download?${q}`,
  relationship: (q: string) => request<Any>(`/relationship?${q}`),
  predictFailure: (b: unknown) => post("/predict/failure", b),
  predictFailureType: (b: unknown) => post("/predict/failure-type", b),
  predictTorque: (b: unknown) => post("/predict/torque", b),
};
