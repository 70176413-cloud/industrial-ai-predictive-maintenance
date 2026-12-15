import type { Any } from "./services/api";

export const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
export function pearson(x: number[], y: number[]): number {
  const mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < x.length; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
export const FEATURES: Record<string, { col: string; short: string; unit: string }> = {
  air: { col: "Air temperature [K]", short: "Air temp", unit: "K" },
  process: { col: "Process temperature [K]", short: "Process temp", unit: "K" },
  rpm: { col: "Rotational speed [rpm]", short: "Rot. speed", unit: "rpm" },
  torque: { col: "Torque [Nm]", short: "Torque", unit: "Nm" },
  wear: { col: "Tool wear [min]", short: "Tool wear", unit: "min" },
};
export const strengthWord = (r: number) => { const a = Math.abs(r); return a >= 0.7 ? "strong" : a >= 0.4 ? "moderate" : a >= 0.2 ? "weak" : "very weak / no"; };
export const modelShort = (m: string) => m.replace("Logistic Regression", "Log. Reg.").replace("Regularization ", "").replace("PCA + Log. Reg.", "PCA + LR").replace("Decision Tree", "Dec. Tree").replace("Polynomial Regression", "Polynomial").replace("Linear Regression", "Linear");
export const sortBy = (a: Any[], k: string, desc = true): Any[] => [...a].sort((x, y) => (desc ? y[k] - x[k] : x[k] - y[k]));
export const FAILURE_COLORS: Record<string, string> = {
  "No Failure": "#8EA0BA", "Heat Dissipation": "#E14B55", "Power Failure": "#E9A23B", Overstrain: "#7C5CE0", "Tool Wear": "#3678F6",
  "Multiple Failures": "#101B35", "Unknown Failure": "#32C5E9", "Random Failure": "#16A36A",
};
export const MODEL_COLORS: Record<string, string> = {
  "Random Forest": "#3678F6", KNN: "#32C5E9", "Decision Tree": "#16A36A", "Naïve Bayes": "#E9A23B", "Logistic Regression": "#E14B55",
  Perceptron: "#7C5CE0", "PCA + Logistic Regression": "#101B35", "Linear Regression": "#E14B55", "Polynomial Regression": "#3678F6",
  "L1 Regularization (Lasso)": "#16A36A", "L2 Regularization (Ridge)": "#E9A23B",
};
export const BIN_LABELS: Record<string, string> = { "0": "No Failure", "1": "Failure" };
