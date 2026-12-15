"""Loads the artifacts exported from the notebook and serves predictions / chart data.
Nothing here trains a model - it only uses the fitted objects exported by notebook_runner."""
import json
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from scipy import stats

ART = Path(__file__).resolve().parent / "artifacts"

FEATURE_KEYS = {  # short API key -> dataset column
    "air": "Air temperature [K]", "process": "Process temperature [K]",
    "rpm": "Rotational speed [rpm]", "torque": "Torque [Nm]", "wear": "Tool wear [min]",
}
NUMERIC = list(FEATURE_KEYS.values())
EXPLORER_COLS = NUMERIC + ["Machine failure"]

COLUMN_DOCS = {
    "UDI": "Unique row identifier (1-10000).",
    "Product ID": "Product serial: a letter for quality variant (L/M/H) plus a number.",
    "Type": "Product quality variant: L (low, ~60%), M (medium, ~30%) or H (high, ~10%).",
    "Air temperature [K]": "Ambient air temperature in Kelvin.",
    "Process temperature [K]": "Temperature of the machining process in Kelvin.",
    "Rotational speed [rpm]": "Spindle rotational speed in revolutions per minute.",
    "Torque [Nm]": "Torque applied by the tool in Newton-metres.",
    "Tool wear [min]": "Minutes of use accumulated on the cutting tool.",
    "Machine failure": "Target: 1 if the machine failed in any mode, otherwise 0.",
    "TWF": "Tool wear failure flag (target only - never used as an input).",
    "HDF": "Heat dissipation failure flag (target only).",
    "PWF": "Power failure flag (target only).",
    "OSF": "Overstrain failure flag (target only).",
    "RNF": "Random failure flag (target only).",
    "Failure Type": "Multiclass target built in the notebook from the flags above.",
    "Split": "Classification split used by the notebook (80% train / 20% test, stratified).",
    "Reg Split": "Regression split used by the notebook (80/20, not stratified).",
    "Cluster": "K-Means operating-profile cluster (notebook model, k=3). Not a failure label.",
}


class NotReady(Exception):
    pass


class Filters:
    def __init__(self, types=None, failure=None, **ranges):
        self.types = [t for t in (types or "").split(",") if t in ("L", "M", "H")]
        self.failure = failure if failure in ("0", "1") else None
        self.ranges = {k: v for k, v in ranges.items() if v is not None}


class ModelService:
    def __init__(self):
        self.loaded = False
        self.error: Optional[dict] = None
        self.models = self.metrics = self.df = None
        self.verified: dict = {}
        self.load()

    # ------------------------------------------------------------------ loading
    def load(self):
        err = ART / "error.json"
        self.error = json.loads(err.read_text(encoding="utf-8")) if err.exists() else None
        try:
            self.models = joblib.load(ART / "models.joblib")
            self.metrics = json.loads((ART / "metrics.json").read_text(encoding="utf-8"))
            self.df = pd.read_csv(ART / "dataset.csv")
        except FileNotFoundError:
            self.loaded = False
            return
        self.loaded = True
        self._self_check()

    def need(self):
        if not self.loaded:
            raise NotReady("Model artifacts are not available yet. Run the notebook export (start.bat does this automatically).")

    def _features_from_rows(self, rows: pd.DataFrame) -> pd.DataFrame:
        X = pd.DataFrame({
            "Air temperature [K]": rows["Air temperature [K]"], "Process temperature [K]": rows["Process temperature [K]"],
            "Rotational speed [rpm]": rows["Rotational speed [rpm]"], "Torque [Nm]": rows["Torque [Nm]"],
            "Tool wear [min]": rows["Tool wear [min]"],
            "Type_L": (rows["Type"] == "L").astype(int), "Type_M": (rows["Type"] == "M").astype(int)})
        return X[self.models["features"]]

    def _binary_predict_matrix(self, name: str, X: pd.DataFrame):
        info = self.models["binary"][name]
        m, kind = info["model"], info["input_kind"]
        if kind == "raw":
            Z = X
        elif kind == "scaled":
            Z = self.models["scaler"].transform(X)
        else:
            Z = self.models["pca"].transform(self.models["scaler"].transform(X))
        return m, Z

    def _self_check(self):
        """Re-predict the held-out test rows with the LOADED models and compare to the confusion matrices
        the notebook produced. Proves the loaded objects are the notebook's models."""
        test = self.df[self.df["Split"] == "test"]
        X, y = self._features_from_rows(test), test["Machine failure"].values
        for name in self.models["binary"]:
            m, Z = self._binary_predict_matrix(name, X)
            p = m.predict(Z)
            tn = int(((y == 0) & (p == 0)).sum()); fp = int(((y == 0) & (p == 1)).sum())
            fn = int(((y == 1) & (p == 0)).sum()); tp = int(((y == 1) & (p == 1)).sum())
            self.verified[name] = [[tn, fp], [fn, tp]] == self.metrics["classification"]["detail"][name]["confusion_matrix"]
        rtest = self.df[self.df["Reg Split"] == "test"]
        Xr = rtest[self.models["reg_features"]]
        for name, m in self.models["regression"].items():
            # dataset order differs from the exported order, so compare the sorted prediction sets
            pred = np.sort(np.round(m.predict(Xr), 3))
            ref = np.sort(np.round(np.asarray(self.metrics["regression"]["detail"][name]["predicted"]), 3))
            self.verified[name] = bool(len(pred) == len(ref) and np.allclose(pred, ref, atol=2e-3))
        mm = self.models["multi_model"]; yp = mm.predict(X); yt = test["Failure Type"].values
        labels = self.metrics["multiclass"]["labels"]
        cm = [[int(((yt == a) & (yp == b)).sum()) for b in labels] for a in labels]
        self.verified["Multiclass Random Forest"] = cm == self.metrics["multiclass"]["confusion_matrix"]

    def health(self):
        out = {"status": "ok" if self.loaded else "not_ready", "artifacts_ready": self.loaded,
               "models_verified_against_notebook": self.verified, "notebook_error": self.error}
        if self.loaded:
            out.update({"sklearn_version": self.metrics["meta"]["sklearn_version"], "exported_at": self.metrics["meta"]["exported_at"],
                        "n_models_loaded": len(self.verified), "all_verified": all(self.verified.values())})
        return out

    # ------------------------------------------------------------------ data helpers
    def filtered(self, f: Filters) -> pd.DataFrame:
        d = self.df
        if f.types: d = d[d["Type"].isin(f.types)]
        if f.failure is not None: d = d[d["Machine failure"] == int(f.failure)]
        for key, col in FEATURE_KEYS.items():
            lo, hi = f.ranges.get(f"{key}_min"), f.ranges.get(f"{key}_max")
            if lo is not None: d = d[d[col] >= lo]
            if hi is not None: d = d[d[col] <= hi]
        return d

    def ranges(self):
        return {k: [float(self.df[c].min()), float(self.df[c].max())] for k, c in FEATURE_KEYS.items()}

    @staticmethod
    def _hist(d: pd.DataFrame, col: str, edges: np.ndarray):
        n = np.histogram(d.loc[d["Machine failure"] == 0, col], bins=edges)[0]
        f = np.histogram(d.loc[d["Machine failure"] == 1, col], bins=edges)[0]
        return [{"x0": float(edges[i]), "x1": float(edges[i + 1]), "label": f"{edges[i]:.4g}", "normal": int(n[i]), "failure": int(f[i])}
                for i in range(len(n))]

    # ------------------------------------------------------------------ endpoints
    def overview(self, f: Filters):
        self.need()
        d = self.filtered(f)
        n = len(d); nf = int(d["Machine failure"].sum())
        hist = {}
        for key, col in FEATURE_KEYS.items():
            lo, hi = self.df[col].min(), self.df[col].max()
            hist[key] = self._hist(d, col, np.linspace(lo, hi, 26)) if n else []
        by_type = []
        for t in ["L", "M", "H"]:
            s = d[d["Type"] == t]
            by_type.append({"type": t, "records": int(len(s)), "failures": int(s["Machine failure"].sum()),
                            "failure_rate": float(s["Machine failure"].mean()) if len(s) else None})
        ft = d.loc[d["Machine failure"] == 1, "Failure Type"].value_counts()
        corr = d[EXPLORER_COLS].corr().round(4) if n > 2 else None
        samp = d.sample(min(1500, n), random_state=42) if n else d
        mb = self.metrics
        return {
            "filtered": {"total": n, "failures": nf, "normal": n - nf, "failure_pct": (nf / n * 100) if n else None},
            "full": {"total": int(len(self.df)), "failures": int(self.df["Machine failure"].sum())},
            "failure_types_among_failures": [{"type": k, "count": int(v)} for k, v in ft.items()],
            "by_type": by_type, "histograms": hist, "ranges": self.ranges(),
            "correlation": {"columns": EXPLORER_COLS, "matrix": [[None if pd.isna(v) else float(v) for v in row] for row in corr.values.tolist()]} if corr is not None else None,
            "scatter_sample": samp[["Type"] + EXPLORER_COLS].to_dict(orient="records"),
            "best": {"classifier": mb["classification"]["best"], "regressor": mb["regression"]["best"]},
            "note": "Charts here are exploratory analysis of the dataset (not model results).",
        }

    def model_metrics(self):
        self.need(); c, r = self.metrics["classification"], self.metrics["regression"]
        return {"meta": self.metrics["meta"], "classification": {k: c[k] for k in ("evaluation", "cv_table", "best", "majority_baseline_accuracy", "importance_forest", "perceptron_weights", "test_class_counts")},
                "regression": {k: r[k] for k in ("evaluation", "best", "coefficients", "lasso_zero_coefficients")},
                "pca": {k: self.metrics["pca"][k] for k in ("variance_retained_notebook", "test_f1_original_LR", "test_f1_pca_LR")},
                "verified": self.verified}

    def classification_results(self):
        self.need(); c = self.metrics["classification"]
        return {"models": list(c["detail"].keys()), "detail": c["detail"], "evaluation": c["evaluation"], "best": c["best"],
                "importance_forest": c["importance_forest"], "perceptron_weights": c["perceptron_weights"],
                "test_class_counts": c["test_class_counts"], "majority_baseline_accuracy": c["majority_baseline_accuracy"],
                "multiclass": self.metrics["multiclass"], "verified": self.verified}

    def regression_results(self):
        self.need(); return {**self.metrics["regression"], "verified": self.verified}

    def clusters(self):
        self.need(); return self.metrics["clusters"]

    def pca(self):
        self.need(); return {**self.metrics["pca"], "elbow": self.metrics["clusters"]["elbow"]}

    # ------------------------------------------------------------------ dataset
    def dataset(self, f: Filters, search, page, page_size, sort_by, sort_dir):
        self.need(); d = self._search(self.filtered(f), search)
        if sort_by and sort_by in d.columns: d = d.sort_values(sort_by, ascending=(sort_dir != "desc"), kind="stable")
        total = len(d); start = (page - 1) * page_size
        return {"total": total, "page": page, "page_size": page_size, "columns": list(d.columns),
                "rows": json.loads(d.iloc[start:start + page_size].to_json(orient="records"))}

    @staticmethod
    def _search(d, search):
        if search:
            s = search.strip().lower()
            mask = d[["Product ID", "Type", "Failure Type", "UDI"]].astype(str).apply(lambda c: c.str.lower().str.contains(s, regex=False)).any(axis=1)
            d = d[mask]
        return d

    def dataset_csv(self, f: Filters, search):
        self.need(); return self._search(self.filtered(f), search).to_csv(index=False)

    def dataset_summary(self):
        self.need(); d = self.df
        cols = [{"name": c, "dtype": str(d[c].dtype), "missing": int(d[c].isna().sum()), "unique": int(d[c].nunique()),
                 "description": COLUMN_DOCS.get(c, "")} for c in d.columns]
        desc = d[NUMERIC].describe().T.round(3).reset_index().rename(columns={"index": "column"}).to_dict(orient="records")
        return {"rows": int(len(d)), "columns": cols, "describe": desc, "total_missing": int(d.isna().sum().sum()),
                "target": {"no_failure": int((d["Machine failure"] == 0).sum()), "failure": int((d["Machine failure"] == 1).sum())},
                "failure_flag_counts": {k: int(d[k].sum()) for k in ["TWF", "HDF", "PWF", "OSF", "RNF"]},
                "type_counts": d["Type"].value_counts().to_dict(),
                "source_note": "Source: UCI AI4I 2020 Predictive Maintenance (synthetic data), exactly as loaded by the notebook."}

    def relationship(self, x, y, f: Filters):
        self.need()
        if x not in EXPLORER_COLS or y not in EXPLORER_COLS: raise ValueError("Unknown feature selection.")
        d = self.filtered(f)[EXPLORER_COLS + ["Type"]].dropna(); n = len(d)
        res = {"x": x, "y": y, "n": n}
        if n < 3 or d[x].nunique() < 2 or d[y].nunique() < 2:
            return {**res, "insufficient": True}
        pr, pp = stats.pearsonr(d[x], d[y]); sr, sp = stats.spearmanr(d[x], d[y])
        slope, icpt = np.polyfit(d[x], d[y], 1)
        xs = np.linspace(d[x].min(), d[x].max(), 2)
        samp = d.sample(min(2500, n), random_state=42)
        try:
            q = pd.qcut(d[x], q=min(12, d[x].nunique()), duplicates="drop")
            g = d.groupby(q, observed=True).agg(x_mid=(x, "mean"), y_mean=(y, "mean"), n=(y, "size"), failure_rate=("Machine failure", "mean")).reset_index(drop=True)
            binned = g.round(5).to_dict(orient="records")
        except ValueError:
            binned = []
        return {**res, "insufficient": False, "pearson": float(pr), "pearson_p": float(pp), "spearman": float(sr), "spearman_p": float(sp),
                "trend": {"slope": float(slope), "intercept": float(icpt), "x": xs.tolist(), "y": (slope * xs + icpt).tolist(),
                          "appropriate": bool(n >= 30 and pp < 0.05 and y != "Machine failure" and x != "Machine failure")},
                "points": [{"x": float(a), "y": float(b), "Machine failure": int(c), "Type": t} for a, b, c, t in
                           zip(samp[x].values, samp[y].values, samp["Machine failure"].values, samp["Type"].values)],
                "points_note": f"showing {len(samp)} of {n} records" if n > len(samp) else f"all {n} records",
                "hist_x": self._hist(d, x, np.linspace(d[x].min(), d[x].max() + 1e-9, 21)) if x != "Machine failure" else [],
                "hist_y": self._hist(d, y, np.linspace(d[y].min(), d[y].max() + 1e-9, 21)) if y != "Machine failure" else [],
                "binned": binned}

    # ------------------------------------------------------------------ predictions
    def _warn(self, ranges: dict, values: dict):
        out = []
        for col, v in values.items():
            lo, hi = ranges[col]
            if v < lo or v > hi:
                out.append(f"{col} = {v:g} is outside the training range ({lo:g} to {hi:g}); the model is extrapolating.")
        return out

    def predict_failure(self, inp):
        self.need()
        name = inp.model or "Random Forest"
        if name not in self.models["binary"]: raise ValueError(f"Unknown model '{name}'.")
        row = pd.DataFrame([{"Type": inp.machine_type, "Air temperature [K]": inp.air_temperature,
                             "Process temperature [K]": inp.process_temperature, "Rotational speed [rpm]": inp.rotational_speed,
                             "Torque [Nm]": inp.torque, "Tool wear [min]": inp.tool_wear}])
        X = self._features_from_rows(row)
        m, Z = self._binary_predict_matrix(name, X)
        pred = int(m.predict(Z)[0])
        has_proba = hasattr(m, "predict_proba")
        score = float(m.predict_proba(Z)[0][1]) if has_proba else None
        warnings = self._warn(self.models["train_ranges"], {c: float(X[c].iloc[0]) for c in NUMERIC})
        if inp.process_temperature <= inp.air_temperature:
            warnings.append("Process temperature is not higher than air temperature, which is unusual in this dataset.")
        if score is None: band = "Score unavailable for this model"
        elif score < 0.20: band = "Low estimated risk"
        elif score < 0.50: band = "Elevated estimated risk"
        else: band = "High estimated risk"
        ev = next(e for e in self.metrics["classification"]["evaluation"] if e["model"] == name)
        return {"model": name, "prediction": pred, "label": "Failure" if pred else "No Failure", "score": score,
                "score_note": "Estimated model score from a class-weighted model. It is NOT a calibrated real-world probability." if has_proba
                              else "This model has no probability output.",
                "risk_band": band,
                "interpretation": ("The model flags this operating state as a failure condition. Inspect the machine and check the most extreme inputs."
                                   if pred else "The model sees no failure condition for these inputs. This does not guarantee the machine will not fail."),
                "input_summary": {"Machine type": inp.machine_type, "Air temperature [K]": inp.air_temperature,
                                  "Process temperature [K]": inp.process_temperature, "Rotational speed [rpm]": inp.rotational_speed,
                                  "Torque [Nm]": inp.torque, "Tool wear [min]": inp.tool_wear},
                "encoded_features": {c: float(X[c].iloc[0]) for c in self.models["features"]},
                "model_test_performance": {"precision": ev["precision"], "recall": ev["recall"], "f1": ev["f1"]},
                "warnings": warnings}

    def predict_failure_type(self, inp):
        self.need()
        row = pd.DataFrame([{"Type": inp.machine_type, "Air temperature [K]": inp.air_temperature,
                             "Process temperature [K]": inp.process_temperature, "Rotational speed [rpm]": inp.rotational_speed,
                             "Torque [Nm]": inp.torque, "Tool wear [min]": inp.tool_wear}])
        X = self._features_from_rows(row); mm = self.models["multi_model"]
        proba = mm.predict_proba(X)[0]
        probs = sorted(({"class": c, "score": float(p)} for c, p in zip(mm.classes_, proba)), key=lambda r: -r["score"])
        rep = self.metrics["multiclass"]["report"]; pred = str(mm.predict(X)[0])
        return {"prediction": pred, "scores": probs, "score_note": "Random Forest class scores (vote shares) - not calibrated probabilities.",
                "predicted_class_test_f1": rep.get(pred, {}).get("f1-score"), "predicted_class_test_support": rep.get(pred, {}).get("support"),
                "warnings": self._warn(self.models["train_ranges"], {c: float(X[c].iloc[0]) for c in NUMERIC}),
                "caution": "This is a model output, not a guaranteed diagnosis. Rare classes have very few training examples."}

    def predict_torque(self, inp):
        self.need()
        cols = self.models["reg_features"]
        X = pd.DataFrame([{"Air temperature [K]": inp.air_temperature, "Process temperature [K]": inp.process_temperature,
                           "Rotational speed [rpm]": inp.rotational_speed, "Tool wear [min]": inp.tool_wear}])[cols]
        preds = {n: float(m.predict(X)[0]) for n, m in self.models["regression"].items()}
        ev = {e["model"]: e for e in self.metrics["regression"]["evaluation"]}["Polynomial Regression"]
        return {"model": "Polynomial Regression", "predicted_torque": preds["Polynomial Regression"], "all_models": preds,
                "test_metrics": {"r2": ev["r2"], "rmse": ev["rmse"], "mae": ev["mae"]},
                "typical_error_note": f"On held-out test data this model is typically off by about {ev['mae']:.1f} Nm (MAE) and {ev['rmse']:.1f} Nm (RMSE).",
                "input_summary": {c: float(X[c].iloc[0]) for c in cols},
                "warnings": self._warn(self.models["reg_train_ranges"], {c: float(X[c].iloc[0]) for c in cols})}


service = ModelService()
