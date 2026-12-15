# ---------------------------------------------------------------------------
# AUTO-GENERATED EXPORT CELL  (appended in memory to a COPY of the notebook)
# It only READS objects that your notebook already created and saves them.
# Nothing is retrained here. Items marked "derived" are computed from your
# fitted notebook models / saved test split (e.g. ROC curves) and are labelled
# as such in the web app.
# ---------------------------------------------------------------------------
import os, json, joblib, datetime
import numpy as np, pandas as pd
from pathlib import Path
import sklearn
from sklearn.metrics import (roc_curve, roc_auc_score, precision_recall_curve,
                             average_precision_score, classification_report,
                             confusion_matrix, f1_score)
from sklearn.decomposition import PCA as _FullPCA

_REQUIRED = ["df","X","y","X_train","X_test","y_train","y_test","scaler","X_train_scaled","X_test_scaled",
 "classification_model","knn_model","tree_model","forest_model","nb_model","perceptron_model","pca_model",
 "y_pred","y_knn_pred","y_tree_pred","y_forest_pred","y_nb_pred","y_pca_pred","y_perceptron_pred",
 "classification_evaluation","classification_cv_table","best_classifier",
 "X_reg","X_reg_train","X_reg_test","y_reg_test","linear_model","poly_model","lasso_model","ridge_model",
 "y_reg_pred","y_poly_pred","y_lasso_pred","y_ridge_pred","regression_evaluation","best_regressor","coefficients",
 "kmeans_model","train_clusters","test_clusters","cluster_summary","cluster_data","inertia",
 "pca","X_train_pca","X_test_pca","y_multi","multi_model","y_multi_test","y_multi_pred","labels","weights","importance"]
_missing = [n for n in _REQUIRED if n not in globals()]
if _missing:
    raise RuntimeError("Export failed: the notebook did not create these objects: " + ", ".join(_missing))

OUT = Path(os.environ["EXPORT_DIR"]); OUT.mkdir(parents=True, exist_ok=True)

def J(o):
    if isinstance(o, dict): return {str(k): J(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)): return [J(v) for v in o]
    if isinstance(o, np.ndarray): return J(o.tolist())
    if isinstance(o, (np.bool_, bool)): return bool(o)
    if isinstance(o, (np.integer,)): return int(o)
    if isinstance(o, (np.floating, float)):
        f = float(o); return None if (np.isnan(f) or np.isinf(f)) else f
    if isinstance(o, pd.DataFrame): return J(o.to_dict(orient="records"))
    if isinstance(o, pd.Series): return J(o.to_dict())
    return o

RENAME = {"Model":"model","Accuracy":"accuracy","Balanced Accuracy":"balanced_accuracy","Precision":"precision",
 "Recall":"recall","F1 Score":"f1","Mean F1":"cv_f1_mean","Standard Deviation":"cv_std","Training F1":"train_f1",
 "Train-Test Gap":"gap","R² Score":"r2","MSE":"mse","RMSE":"rmse","Mean R²":"cv_r2_mean","Training R²":"train_r2","MAE":"mae"}
def recs(frame): return J(frame.rename(columns=RENAME).to_dict(orient="records"))

def thin_idx(n, k=250):
    return np.unique(np.linspace(0, n - 1, min(n, k)).astype(int))

FEATURES = list(X.columns)

# ---------------- binary classifiers (exact notebook objects) ----------------
BIN = {
 "Logistic Regression":        (classification_model, "scaled", y_pred),
 "KNN":                        (knn_model,            "scaled", y_knn_pred),
 "Decision Tree":              (tree_model,           "raw",    y_tree_pred),
 "Random Forest":              (forest_model,         "raw",    y_forest_pred),
 "Naïve Bayes":                (nb_model,             "scaled", y_nb_pred),
 "Perceptron":                 (perceptron_model,     "scaled", y_perceptron_pred),
 "PCA + Logistic Regression":  (pca_model,            "pca",    y_pca_pred),
}
TEST_INPUT = {"raw": X_test, "scaled": X_test_scaled, "pca": X_test_pca}
cls_detail = {}
for name, (m, kind, pred) in BIN.items():
    Xt = TEST_INPUT[kind]
    if not np.array_equal(m.predict(Xt), np.asarray(pred)):
        raise RuntimeError(f"Verification failed: exported {name} does not reproduce the notebook predictions")
    if hasattr(m, "predict_proba"):
        s, stype = m.predict_proba(Xt)[:, 1], "predicted probability"
    else:
        s, stype = m.decision_function(Xt), "decision-function score (no probabilities)"
    fpr, tpr, _ = roc_curve(y_test, s); i = thin_idx(len(fpr))
    pr, rc, _ = precision_recall_curve(y_test, s); j = thin_idx(len(pr))
    cls_detail[name] = {
        "input_kind": kind, "score_type": stype, "reproduces_notebook_predictions": True,
        "confusion_matrix": confusion_matrix(y_test, pred).tolist(),
        "report": classification_report(y_test, pred, output_dict=True, zero_division=0),
        "roc": {"fpr": fpr[i], "tpr": tpr[i], "auc": roc_auc_score(y_test, s)},
        "pr": {"precision": pr[j], "recall": rc[j], "ap": average_precision_score(y_test, s)},
    }

# ---------------- regression (exact notebook objects) ----------------
REG = {"Linear Regression": (linear_model, y_reg_pred), "Polynomial Regression": (poly_model, y_poly_pred),
       "L1 Regularization (Lasso)": (lasso_model, y_lasso_pred), "L2 Regularization (Ridge)": (ridge_model, y_ridge_pred)}
actual = np.asarray(y_reg_test)
bins = [0, 20, 30, 40, 50, 100]
bin_labels = ["<20", "20-30", "30-40", "40-50", ">50"]
bin_id = pd.cut(actual, bins=bins, labels=bin_labels, right=False)
med = X_reg_train.median()
rpm_col = "Rotational speed [rpm]"
grid = np.linspace(X_reg_train[rpm_col].min(), X_reg_train[rpm_col].max(), 80)
gdf = pd.DataFrame({c: np.repeat(med[c], len(grid)) for c in X_reg.columns}); gdf[rpm_col] = grid
reg_detail = {}
for name, (m, pred) in REG.items():
    if not np.allclose(m.predict(X_reg_test), pred):
        raise RuntimeError(f"Verification failed: exported {name} does not reproduce the notebook predictions")
    err = np.abs(actual - pred)
    reg_detail[name] = {
        "predicted": np.round(pred, 4), "residual": np.round(actual - pred, 4),
        "error_by_range": [{"range": b, "n": int((bin_id == b).sum()),
                            "mae": float(err[np.asarray(bin_id == b)].mean()) if (bin_id == b).any() else None} for b in bin_labels],
        "curve_vs_rpm": np.round(m.predict(gdf), 4),
    }
reg_extra = {"actual": np.round(actual, 4), "rpm_grid": np.round(grid, 2),
             "curve_fixed_at_training_median": J(med), "error_bins": bin_labels}

# ---------------- multiclass ----------------
multi = {
  "labels": labels, "classes_in_model": list(multi_model.classes_),
  "distribution_all": y_multi.value_counts(), "distribution_test": y_multi_test.value_counts(),
  "confusion_matrix": confusion_matrix(y_multi_test, y_multi_pred, labels=labels).tolist(),
  "report": classification_report(y_multi_test, y_multi_pred, labels=labels, output_dict=True, zero_division=0),
  "macro_f1": f1_score(y_multi_test, y_multi_pred, labels=labels, average="macro", zero_division=0),
  "feature_importance": dict(zip(FEATURES, multi_model.feature_importances_)),
  "no_failure_records_with_flag": int(((df["Machine failure"] == 0) & (df[["TWF","HDF","PWF","OSF","RNF"]].sum(axis=1) > 0)).sum()),
}

# ---------------- clustering + PCA ----------------
sil = __import__("sklearn.metrics", fromlist=["silhouette_score"]).silhouette_score(
        X_train_scaled, train_clusters, sample_size=2000, random_state=42)
centers_scaled = kmeans_model.cluster_centers_
centers_orig = scaler.inverse_transform(centers_scaled)
rng = np.random.RandomState(42)
tr_fail = np.asarray(y_train) == 1
keep = np.where(tr_fail)[0].tolist() + rng.choice(np.where(~tr_fail)[0], 1500, replace=False).tolist()
keep = np.array(sorted(keep))
Xtr_np = X_train.reset_index(drop=True)
pts = pd.DataFrame({
  "pc1": X_train_pca[keep, 0], "pc2": X_train_pca[keep, 1], "cluster": np.asarray(train_clusters)[keep],
  "failure": np.asarray(y_train)[keep],
  "air": Xtr_np.iloc[keep]["Air temperature [K]"].values, "process": Xtr_np.iloc[keep]["Process temperature [K]"].values,
  "rpm": Xtr_np.iloc[keep]["Rotational speed [rpm]"].values, "torque": Xtr_np.iloc[keep]["Torque [Nm]"].values,
  "wear": Xtr_np.iloc[keep]["Tool wear [min]"].values})
full_pca = _FullPCA(n_components=len(FEATURES)).fit(X_train_scaled)
clusters = {
  "k": int(kmeans_model.n_clusters), "silhouette_train": sil,
  "elbow": {"k": list(range(1, len(inertia) + 1)), "inertia": inertia},
  "summary": cluster_summary.reset_index(), "profile_means": cluster_data.groupby("Cluster").mean().reset_index(),
  "test_sizes": np.bincount(test_clusters, minlength=kmeans_model.n_clusters),
  "centroids_standardized": [dict(zip(FEATURES, r)) for r in centers_scaled],
  "centroids_original_units": [dict(zip(FEATURES, r)) for r in centers_orig],
  "centroids_pca": pca.transform(centers_scaled),
  "points_sample": pts, "points_note": f"all {int(tr_fail.sum())} failure records + 1500 random normal training records (display sample)",
}
pca_out = {
  "n_components_notebook": int(pca.n_components_), "explained_variance_ratio_notebook": pca.explained_variance_ratio_,
  "variance_retained_notebook": float(pca.explained_variance_ratio_.sum()),
  "loadings_notebook": {f"PC{i+1}": dict(zip(FEATURES, comp)) for i, comp in enumerate(pca.components_)},
  "full_explained_variance_ratio_DERIVED": full_pca.explained_variance_ratio_,
  "full_cumulative_DERIVED": np.cumsum(full_pca.explained_variance_ratio_),
  "feature_names": FEATURES, "points_sample": pts, "test_f1_original_LR": f1_score(y_test, y_pred),
  "test_f1_pca_LR": f1_score(y_test, pca_model.predict(X_test_pca), zero_division=0),
}

# ---------------- dataset used by the notebook ----------------
ds = df.copy()
ds.columns = [c.lstrip("\ufeff") for c in ds.columns]
ds["Failure Type"] = y_multi
ds["Split"] = np.where(ds.index.isin(X_test.index), "test", "train")
ds["Reg Split"] = np.where(ds.index.isin(X_reg_test.index), "test", "train")
ds["Cluster"] = kmeans_model.predict(scaler.transform(X))
ds.to_csv(OUT / "dataset.csv", index=False)

# ---------------- models (fitted notebook objects) ----------------
joblib.dump({
  "features": FEATURES, "reg_features": list(X_reg.columns), "scaler": scaler,
  "binary": {n: {"model": v[0], "input_kind": v[1]} for n, v in BIN.items()},
  "pca": pca, "multi_model": multi_model, "multi_labels": labels,
  "regression": {n: v[0] for n, v in REG.items()}, "kmeans": kmeans_model,
  "train_ranges": {c: [float(X_train[c].min()), float(X_train[c].max())] for c in FEATURES if c in df.columns},
  "reg_train_ranges": {c: [float(X_reg_train[c].min()), float(X_reg_train[c].max())] for c in X_reg.columns},
}, OUT / "models.joblib", compress=3)

metrics = {
  "meta": {"sklearn_version": sklearn.__version__, "exported_at": datetime.datetime.utcnow().isoformat() + "Z",
           "n_train": int(len(X_train)), "n_test": int(len(X_test)), "features": FEATURES,
           "reg_features": list(X_reg.columns), "reg_n_train": int(len(X_reg_train)), "reg_n_test": int(len(X_reg_test))},
  "classification": {"evaluation": recs(classification_evaluation), "cv_table": recs(classification_cv_table),
        "best": {"model": best_classifier["Model"], "cv_f1_mean": best_classifier["Mean F1"], "precision": best_classifier["Precision"],
                 "recall": best_classifier["Recall"], "f1": best_classifier["F1 Score"]},
        "majority_baseline_accuracy": float((y_test == 0).mean()), "detail": cls_detail,
        "importance_forest": dict(importance), "perceptron_weights": dict(weights),
        "test_class_counts": y_test.value_counts()},
  "regression": {"evaluation": recs(regression_evaluation),
        "best": {"model": best_regressor["Model"], "cv_r2_mean": best_regressor["Mean R²"], "r2": best_regressor["R² Score"],
                 "rmse": best_regressor["RMSE"]},
        "detail": reg_detail, "extra": reg_extra, "coefficients": recs(coefficients),
        "lasso_zero_coefficients": int(np.isclose(lasso_model.named_steps["lasso"].coef_, 0).sum())},
  "multiclass": multi, "clusters": clusters, "pca": pca_out,
}
(OUT / "metrics.json").write_text(json.dumps(J(metrics)), encoding="utf-8")
print("EXPORT_OK", sorted(p.name for p in OUT.iterdir()))
